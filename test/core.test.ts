import { describe, expect, it } from 'vitest';
import { summarizeNumeric, viewportWidthAxis } from '../src/axes/viewport-width.ts';
import { aggregate } from '../src/core/aggregate.ts';
import { planStates } from '../src/core/plan.ts';
import type { Axis, Finding } from '../src/core/types.ts';

describe('summarizeNumeric', () => {
  const tested = [320, 400, 480, 560, 640];

  it('joins contiguous tested values into ranges', () => {
    expect(summarizeNumeric([320, 400, 480], tested, 'px')).toBe('320–480px');
    expect(summarizeNumeric([320, 480, 560], tested, 'px')).toBe('320px, 480–560px');
  });

  it('says so when every tested value is affected', () => {
    expect(summarizeNumeric(tested, tested, 'px')).toBe('all tested values (320–640px)');
  });
});

describe('planStates', () => {
  it('puts the baseline first and varies one axis at a time', () => {
    const width = viewportWidthAxis({ values: [320, 640], baseline: 1440 });
    const theme: Axis<string> = {
      id: 'theme',
      baseline: 'light',
      values: ['light', 'dark'],
      apply: async () => {},
      format: (value) => value,
      summarize: (present) => present.join(', '),
    };

    expect(planStates([width, theme]).map((state) => state.id)).toEqual([
      'viewport-width=1440px,theme=light',
      'viewport-width=320px,theme=light',
      'viewport-width=640px,theme=light',
      'viewport-width=1440px,theme=dark',
    ]);
  });
});

describe('aggregate', () => {
  it('merges findings for one element across states into one issue', () => {
    const width = viewportWidthAxis({ values: [320, 400, 480], baseline: 480 });
    const states = planStates([width]);
    const stateAt = (px: number) => states.find((s) => s.values['viewport-width'] === px)!;
    const finding = (px: number, amount: number, id = 7): Finding => ({
      ruleId: 'element-protrusion',
      targetId: 'page',
      state: stateAt(px),
      subject: { id, selector: `#n${id}` },
      message: `extends ${amount}px`,
      confidence: px === 320 ? 'high' : 'medium',
      magnitude: amount,
    });

    const issues = aggregate([finding(400, 5), finding(320, 40), finding(320, 3, 8)], [width], states);

    expect(issues).toHaveLength(2);
    expect(issues[0]).toMatchObject({
      subject: { id: 7 },
      message: 'extends 40px',
      confidence: 'high',
      where: { 'viewport-width': '320–400px' },
    });
    expect(issues[0].worstState.id).toBe('viewport-width=320px');
  });
});
