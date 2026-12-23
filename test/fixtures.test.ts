import { fileURLToPath, pathToFileURL } from 'node:url';
import { chromium } from 'playwright';
import type { Browser } from 'playwright';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { builtinRules, range, run, urls, viewportWidthAxis } from '../src/index.ts';
import type { Confidence, Issue } from '../src/index.ts';

let browser: Browser;
beforeAll(async () => {
  browser = await chromium.launch();
});
afterAll(async () => {
  await browser.close();
});

async function runFixture(name: string, minConfidence: Confidence = 'high') {
  const path = fileURLToPath(new URL(`../fixtures/${name}`, import.meta.url));
  const result = await run({
    source: urls([pathToFileURL(path).href]),
    rules: builtinRules,
    axes: [viewportWidthAxis({ values: range(320, 1440, 80), baseline: 1440 })],
    minConfidence,
    browser,
  });
  return result.targets[0];
}

async function lintFixture(name: string, minConfidence: Confidence = 'high'): Promise<Issue[]> {
  return (await runFixture(name, minConfidence)).issues;
}

describe('protrusion-flex-row.html', () => {
  it('reports the label pushed out of the file header at narrow widths', async () => {
    const issues = await lintFixture('protrusion-flex-row.html');
    const issue = issues.find(
      (i) => i.ruleId === 'element-protrusion' && i.subject?.selector.includes('label.viewed'),
    );

    expect(issue).toBeDefined();
    expect(issue!.confidence).toBe('high');
    expect(issue!.container?.selector).toContain('div.file-header');
    expect(issue!.message).toMatch(/past the right edge of its container/);
    expect(issue!.where['viewport-width']).toMatch(/^320/);
    expect(issue!.states.every((state) => !state.isBaseline)).toBe(true);
  });

  it('does not report the children of the protruding label separately', async () => {
    const issues = await lintFixture('protrusion-flex-row.html');
    const subjects = issues
      .filter((i) => i.ruleId === 'element-protrusion')
      .map((i) => i.subject?.selector);
    expect(subjects.some((selector) => selector?.includes('input'))).toBe(false);
  });
  it('reports one group: leaving the viewport is a consequence of leaving the container', async () => {
    const { groups } = await runFixture('protrusion-flex-row.html');

    expect(groups).toHaveLength(1);
    expect(groups[0].ruleId).toBe('element-protrusion');
    expect(groups[0].container?.selector).toContain('div.file-header');
    expect(groups[0].consequences.map((issue) => issue.ruleId)).toEqual(['viewport-protrusion']);
  });
});

describe('text-overflow.html', () => {
  it('reports each text that spills out of its box, and nothing else', async () => {
    const issues = await lintFixture('text-overflow.html');
    const found = issues.map((i) => [i.ruleId, i.subject?.selector, i.container?.selector]);
    const has = (part: string) => expect.stringContaining(part);

    expect(found).toHaveLength(3);
    expect(found).toEqual(
      expect.arrayContaining([
        ['text-overflow', has('button.comment'), has('button.comment')],
        ['text-overflow', has('button.viewed > span'), has('button.viewed')],
        ['text-overflow', has('div.token'), has('div.token')],
      ]),
    );
    expect(issues.every((i) => i.confidence === 'high')).toBe(true);
  });

  it('names the edge the text crosses', async () => {
    const issues = await lintFixture('text-overflow.html');
    const messageOf = (part: string) =>
      issues.find((i) => i.subject?.selector.includes(part))?.message;
    expect(messageOf('button.comment')).toMatch(/^text extends \d+px past the bottom edge of its own box$/);
    expect(messageOf('button.viewed')).toMatch(/past the bottom edge of its container$/);
    expect(messageOf('div.token')).toMatch(/past the right edge of its own box$/);
  });
});

describe('viewport-fixed-width.html', () => {
  it('reports the fixed-width block once, not its children', async () => {
    const issues = await lintFixture('viewport-fixed-width.html');
    const viewport = issues.filter((i) => i.ruleId === 'viewport-protrusion');

    expect(viewport).toHaveLength(1);
    expect(viewport[0].subject?.selector).toContain('pre.snippet');
    expect(viewport[0].confidence).toBe('high');
    expect(viewport[0].where['viewport-width']).toBe('320–640px');
  });
});

describe('intentional-overflow.html', () => {
  it('reports nothing at the default confidence threshold', async () => {
    expect(await lintFixture('intentional-overflow.html')).toEqual([]);
  });

  it('reports only the full-bleed ribbon at medium confidence', async () => {
    const issues = await lintFixture('intentional-overflow.html', 'medium');
    expect(issues.map((i) => [i.ruleId, i.subject?.selector])).toEqual([
      ['element-protrusion', expect.stringContaining('div.ribbon')],
    ]);
  });
});
