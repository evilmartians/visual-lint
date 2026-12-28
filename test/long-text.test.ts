import { fileURLToPath, pathToFileURL } from 'node:url';
import { chromium } from 'playwright';
import type { Browser } from 'playwright';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { builtinRules, range, run, textLength, urls, viewportWidthAxis } from '../src/index.ts';

const url = pathToFileURL(
  fileURLToPath(new URL('../fixtures/long-text.html', import.meta.url)),
).href;

let browser: Browser;
beforeAll(async () => {
  browser = await chromium.launch();
});
afterAll(async () => {
  await browser.close();
});

async function lint(combined: boolean) {
  const result = await run({
    source: urls([url]),
    rules: builtinRules,
    axes: [viewportWidthAxis({ values: range(320, 1440, 160), baseline: 1440 })],
    combinedAxes: combined ? [textLength] : [],
    minConfidence: 'low',
    browser,
  });
  return result.targets[0].issues;
}

describe('the text-length axis', () => {
  it('finds a layout that breaks only when a path is long, even at the baseline width', async () => {
    expect(await lint(false)).toEqual([]);

    const issues = await lint(true);
    expect(issues.map((i) => [i.ruleId, i.subject?.selector])).toEqual([
      ['text-overflow', expect.stringContaining('button.comment')],
    ]);
    expect(issues[0].confidence).toBe('high');
    expect(issues[0].where['text-length']).toBe('only with long file paths or URLs');
    expect(issues[0].states.map((s) => s.id)).toContain('viewport-width=1440px,text-length=long');
  });

  it('lengthens the text again when the page renders again after a resize', async () => {
    const html = `<style>div { width: 200px; border: 1px solid } b { white-space: nowrap }</style><div></div>
      <script>
        const render = () => { document.querySelector('div').innerHTML = '<b>src/Row.tsx</b>'; };
        render();
        addEventListener('resize', () => requestAnimationFrame(render));
      </script>`;
    const result = await run({
      source: { id: 'html', targets: async () => [{ id: 'page', open: (page) => page.setContent(html) }] },
      rules: builtinRules,
      axes: [viewportWidthAxis({ values: [600, 1000], baseline: 1440 })],
      combinedAxes: [textLength],
      minConfidence: 'low',
      browser,
    });
    const states = result.targets[0].issues.flatMap((i) => i.states.map((s) => s.id));
    expect(new Set(states)).toEqual(
      new Set([600, 1000, 1440].map((width) => `viewport-width=${width}px,text-length=long`)),
    );
  });

  it('changes only paths and URLs, and puts the original text back', async () => {
    const page = await browser.newPage();
    await page.goto(url);
    const text = (selector: string) => page.locator(selector).textContent();
    const before = await page.locator('main').innerHTML();

    await textLength.apply(page, 'long');
    expect(await text('.header .path')).toMatch(/^src\/.+\/Row\w+\.tsx$/);
    expect(await text('.breaks .path')).toMatch(/^https:\/\/example\.com\/.+\/orders\w+$/);
    expect((await text('.header .path'))!.length).toBeGreaterThanOrEqual(90);
    expect(await text('main > p:first-of-type')).toBe('Prose that mentions src/ui/OrderRow.tsx, and/or a date such as 12/23/2026.');
    expect(await text('.plain')).toBe('24/7');
    expect(await text('.extension')).toBe('.css');
    expect(await text('.line')).toMatch(/^src\/.+\/Row\w+\.tsx:14$/);
    expect(await text('pre')).toBe('src/ui/OrderRow.tsx');

    await textLength.apply(page, 'original');
    expect(await page.locator('main').innerHTML()).toBe(before);
    await page.close();
  });
});
