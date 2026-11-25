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

async function lintFixture(name: string, minConfidence: Confidence = 'high'): Promise<Issue[]> {
  const path = fileURLToPath(new URL(`../fixtures/${name}`, import.meta.url));
  const result = await run({
    source: urls([pathToFileURL(path).href]),
    rules: builtinRules,
    axes: [viewportWidthAxis({ values: range(320, 1440, 80), baseline: 1440 })],
    minConfidence,
    browser,
  });
  return result.targets[0].issues;
}

describe('protrusion-flex-row.html', () => {
  it('reports the label pushed out of the file header at narrow widths', async () => {
    const issues = await lintFixture('protrusion-flex-row.html');
    const issue = issues.find(
      (i) => i.ruleId === 'element-protrusion' && i.subject?.selector.includes('label.viewed'),
    );

    expect(issue).toBeDefined();
    expect(issue!.confidence).toBe('high');
    expect(issue!.related?.container.selector).toContain('div.file-header');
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
