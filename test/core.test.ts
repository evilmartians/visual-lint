import { describe, expect, it } from 'vitest';
import { textLength } from '../src/axes/text-length.ts';
import { summarizeNumeric, viewportWidthAxis } from '../src/axes/viewport-width.ts';
import { aggregate } from '../src/core/aggregate.ts';
import { group } from '../src/core/group.ts';
import { planStates } from '../src/core/plan.ts';
import type { Axis, Finding, Issue, NodeRef } from '../src/core/types.ts';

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

describe('planStates with a combined axis', () => {
  it('repeats every state for its other values, after the original ones', () => {
    const width = viewportWidthAxis({ values: [320], baseline: 1440 });
    expect(planStates([width], [textLength]).map((state) => [state.id, state.isBaseline])).toEqual([
      ['viewport-width=1440px,text-length=original', true],
      ['viewport-width=320px,text-length=original', false],
      ['viewport-width=1440px,text-length=long', false],
      ['viewport-width=320px,text-length=long', false],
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

describe('group', () => {
  const width = viewportWidthAxis({ values: [320, 400, 480], baseline: 480 });
  const states = planStates([width]);
  const at = (...px: number[]) => states.filter((s) => px.includes(s.values['viewport-width'] as number));

  const node = (id: number, ancestors: number[], pattern: string): NodeRef => ({
    id,
    selector: `#n${id}`,
    ancestors,
    pattern,
  });
  const issue = (
    ruleId: string,
    subject: NodeRef,
    px: number[],
    magnitude: number,
    container?: NodeRef,
  ): Issue => ({
    ruleId,
    targetId: 'page',
    subject,
    container,
    message: `extends ${magnitude}px`,
    magnitude,
    confidence: 'high',
    where: {},
    worstState: at(px[0])[0],
    states: at(...px),
    findings: [],
  });

  const toolbar = node(10, [1], 'html>body>div.toolbar');
  const buttonA = node(11, [10, 1], 'html>body>div>button.a');
  const buttonB = node(12, [10, 1], 'html>body>div>button.b');
  const icon = node(13, [11, 10, 1], 'html>body>div>button>svg');

  it('groups issues of one rule by container, worst first', () => {
    const groups = group(
      [
        issue('element-protrusion', buttonA, [320], 10, toolbar),
        issue('element-protrusion', buttonB, [320, 400], 40, toolbar),
      ],
      [width],
      states,
    );

    expect(groups).toHaveLength(1);
    expect(groups[0].container?.id).toBe(10);
    expect(groups[0].issues.map((i) => i.subject?.id)).toEqual([12, 11]);
    expect(groups[0].where['viewport-width']).toBe('320–400px');
  });

  it('turns issues on the same or a nested element into consequences', () => {
    const groups = group(
      [
        issue('viewport-protrusion', buttonA, [320], 5),
        issue('element-protrusion', buttonA, [320, 400], 10, toolbar),
        issue('viewport-protrusion', icon, [320], 3),
      ],
      [width],
      states,
      ['element-protrusion', 'viewport-protrusion'],
    );

    expect(groups).toHaveLength(1);
    expect(groups[0].ruleId).toBe('element-protrusion');
    expect(groups[0].consequences.map((i) => i.subject?.id).sort()).toEqual([11, 13]);
  });

  it('keeps a nested issue that occurs in states its ancestor does not cover', () => {
    const groups = group(
      [
        issue('viewport-protrusion', buttonA, [320], 10),
        issue('viewport-protrusion', icon, [320, 400], 3),
      ],
      [width],
      states,
    );
    expect(groups).toHaveLength(2);
  });

  it('keeps an issue that occurs in states the other issue on its element does not cover', () => {
    const groups = group(
      [
        issue('element-protrusion', buttonA, [320], 10, toolbar),
        issue('text-overflow', buttonA, [320, 400], 5, buttonA),
      ],
      [width],
      states,
      ['element-protrusion', 'text-overflow'],
    );
    expect(groups.map((g) => g.ruleId).sort()).toEqual(['element-protrusion', 'text-overflow']);
  });

  it('collapses the same problem in repeated components', () => {
    const card = (id: number) => node(id, [1], 'html>body>section.card');
    const title = (id: number, parent: number) => node(id, [parent, 1], 'html>body>section>h2');
    const groups = group(
      [
        issue('element-protrusion', title(21, 20), [320], 10, card(20)),
        issue('element-protrusion', title(31, 30), [320, 400], 25, card(30)),
      ],
      [width],
      states,
    );

    expect(groups).toHaveLength(1);
    expect(groups[0].container?.id).toBe(30);
    expect(groups[0].similar.map((n) => n.id)).toEqual([20]);
    expect(groups[0].where['viewport-width']).toBe('320–400px');
  });
});
