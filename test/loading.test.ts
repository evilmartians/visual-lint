import { createServer } from 'node:http';
import type { Server, ServerResponse } from 'node:http';
import type { AddressInfo } from 'node:net';
import { chromium } from 'playwright';
import type { Browser } from 'playwright';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { agentReporter, builtinRules, jsonReporter, range, run, urls, viewportWidthAxis } from '../src/index.ts';
import type { RunResult, UrlsOptions } from '../src/index.ts';

/** How long the app's data request takes: longer than a whole sweep of the widths. */
const DATA_DELAY = 1000;

/** Renders a block that is too wide for narrow viewports, once `ready` resolves. */
const page = (ready: string) => `<!doctype html>
<meta name="viewport" content="width=device-width, initial-scale=1">
<style>body { margin: 0 } .toolbar { width: 700px; height: 40px; background: #ddd }</style>
<div id="app"></div>
<script>
  ${ready}.then(() => {
    document.getElementById('app').innerHTML = '<div class="toolbar">toolbar</div>';
  });
</script>`;

const PAGES: Record<string, string> = {
  // A single-page app: content appears after a request made at load.
  '/fetch': page(`fetch('/data')`),
  // Content appears late with no request in flight, so only a selector can tell.
  '/timer': page(`new Promise((resolve) => setTimeout(resolve, ${DATA_DELAY}))`),
  // Renders at once, but keeps a request open forever, like long polling.
  '/polling': page(`(fetch('/hang'), Promise.resolve())`),
  // Starts loading a font after load, and the font never arrives.
  '/font': page(`new Promise((resolve) => addEventListener('load', () => setTimeout(() => {
    const font = new FontFace('Late', 'url(/hang)');
    document.fonts.add(font);
    font.load();
    resolve();
  }, 50)))`),
  // A script that never yields once the page has loaded.
  '/frozen': page(`(addEventListener('load', () => setTimeout(() => { for (;;); }, 200)), Promise.resolve())`),
};

let browser: Browser;
let server: Server;
let origin: string;
const hanging: ServerResponse[] = [];

beforeAll(async () => {
  browser = await chromium.launch();
  server = createServer((request, response) => {
    const path = request.url ?? '/';
    if (path in PAGES) {
      response.setHeader('content-type', 'text/html');
      response.end(PAGES[path]);
    } else if (path === '/data') {
      setTimeout(() => response.end('{}'), DATA_DELAY);
    } else if (path === '/hang') {
      hanging.push(response);
    } else {
      response.statusCode = 404;
      response.end();
    }
  });
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  origin = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
});

afterAll(async () => {
  await browser.close();
  for (const response of hanging) response.destroy();
  await new Promise((resolve) => server.close(resolve));
});

function lint(path: string, options?: UrlsOptions, stateTimeout?: number): Promise<RunResult> {
  return run({
    source: urls([origin + path], options),
    rules: builtinRules,
    axes: [viewportWidthAxis({ values: range(320, 1440, 80), baseline: 1440 })],
    stateTimeout,
    browser,
  });
}

function toolbarWidths(result: RunResult): string | undefined {
  return result.targets[0].issues.find(
    (issue) => issue.ruleId === 'viewport-protrusion' && issue.subject?.selector.includes('toolbar'),
  )?.where['viewport-width'];
}

async function render(result: RunResult, reporter: typeof agentReporter): Promise<string> {
  const chunks: string[] = [];
  await reporter.report(result, { write: (text) => chunks.push(text) });
  return chunks.join('');
}

describe('a page that renders after loading data', () => {
  it('is measured only after the request has finished', async () => {
    const result = await lint('/fetch');

    expect(toolbarWidths(result)).toBe('320–640px');
    expect(result.targets[0].warnings).toEqual([]);
  });
});

describe('a page that renders late with no request in flight', () => {
  it('is measured after the awaited selector appears', async () => {
    const result = await lint('/timer', { waitFor: '.toolbar' });

    expect(toolbarWidths(result)).toBe('320–640px');
  });

  it('fails when the awaited selector never appears', async () => {
    await expect(lint('/timer', { waitFor: '.no-such-element', timeout: 300 })).rejects.toThrow(
      /"\.no-such-element" did not appear within 300ms/,
    );
  });
});

describe('a page whose network never goes idle', () => {
  it('is still measured, and the result carries a warning', async () => {
    const result = await lint('/polling', { timeout: 1000 });

    expect(toolbarWidths(result)).toBe('320–640px');
    expect(result.targets[0].warnings).toEqual([
      expect.stringMatching(/network was still busy after 1000ms/),
    ]);
  });

  it('is measured without the network wait or a warning when that wait is turned off', async () => {
    const started = Date.now();
    const result = await lint('/polling', { networkIdle: false, waitFor: '.toolbar', timeout: 5000 });

    expect(toolbarWidths(result)).toBe('320–640px');
    expect(result.targets[0].warnings).toEqual([]);
    expect(Date.now() - started).toBeLessThan(5000);
  });

  it('shows the warning in both report formats', async () => {
    const result = await lint('/polling', { timeout: 1000 });

    expect(await render(result, agentReporter)).toMatch(/warning: .*network was still busy/);
    expect(JSON.parse(await render(result, jsonReporter)).targets[0].warnings).toHaveLength(1);
  });
});

describe('a page that would otherwise hang the run', () => {
  it('is measured with a warning when a font never arrives', { timeout: 20_000 }, async () => {
    const result = await lint('/font', { timeout: 500 });

    expect(toolbarWidths(result)).toBe('320–640px');
    expect(result.targets[0].warnings).toContainEqual(expect.stringMatching(/fonts were still loading/));
  });

  it('fails when the page stops responding', { timeout: 20_000 }, async () => {
    await expect(lint('/frozen', { timeout: 500 }, 1000)).rejects.toThrow(/did not respond within 1000ms/);
  });
});
