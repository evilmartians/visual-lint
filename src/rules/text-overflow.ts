import { viewportWidth } from '../axes/viewport-width.ts';
import { indexById, layout, nodeRef } from '../collectors/layout.ts';
import type { LayoutData, LayoutNode } from '../collectors/layout.ts';
import { read } from '../core/types.ts';
import type { Rect, Rule, RuleFinding } from '../core/types.ts';
import { isRoot, visualContainer } from './visual-container.ts';

// Heuristics and known gaps: docs/rules/text-overflow.md

/** Overflow up to this many pixels is treated as rounding. */
const TOLERANCE = 1;

/**
 * Vertical overflow up to this share of a line is ignored: a line's box
 * includes space above and below the glyphs, so tight labels exceed theirs.
 */
const LINE_TOLERANCE = 0.25;

type Side = 'left' | 'right' | 'top' | 'bottom';

interface Overflow {
  node: LayoutNode;
  container: LayoutNode;
  rect: Rect;
  side: Side;
  amount: number;
}

/** How far `inner` extends past each edge of `outer`. Negative when inside. */
const excess = (inner: Rect, outer: Rect): Record<Side, number> => ({
  left: outer.x - inner.x,
  right: inner.x + inner.width - (outer.x + outer.width),
  top: outer.y - inner.y,
  bottom: inner.y + inner.height - (outer.y + outer.height),
});

function overflows(data: LayoutData, byId: Map<number, LayoutNode>): Map<number, Overflow> {
  const found = new Map<number, Overflow>();

  for (const node of data.nodes) {
    if (!node.text || !node.rendered || isRoot(node)) continue;
    const container = visualContainer(node, byId);
    if (!container || (node.transformed && container !== node)) continue;

    const { rect, lineHeight } = node.text;
    const text = excess(rect, container.rect);
    const box = excess(node.rect, container.rect);

    let worst: { side: Side; amount: number } | null = null;
    for (const side of ['left', 'right', 'top', 'bottom'] as const) {
      const vertical = side === 'top' || side === 'bottom';
      // Inline boxes routinely exceed their line vertically.
      if (vertical && container.display === 'inline') continue;
      // The element itself protrudes: element-protrusion reports that, except
      // vertically for inline elements.
      const boxIsChecked = node.visible && !(vertical && node.display === 'inline');
      if (boxIsChecked && box[side] > TOLERANCE) continue;

      const tolerance = vertical ? Math.max(TOLERANCE, lineHeight * LINE_TOLERANCE) : TOLERANCE;
      const amount = text[side];
      if (amount > tolerance && amount > (worst?.amount ?? 0)) worst = { side, amount };
    }
    if (worst) found.set(node.id, { node, container, rect, ...worst });
  }
  return found;
}

export const textOverflow: Rule = {
  id: 'text-overflow',
  description: 'Text spills out of the box it is drawn in.',
  hint:
    'Usually a label that wraps inside a fixed height, or a long word in a narrow box. ' +
    'Keep a short label on one line (white-space: nowrap with flex-shrink: 0), use ' +
    'min-height instead of height so the box can grow, or let long words break ' +
    '(overflow-wrap: anywhere).',
  collectors: [layout],
  axes: [viewportWidth],

  check({ observations, baseline }) {
    const baselineData = read(baseline, layout);
    const baselineOverflows = overflows(baselineData, indexById(baselineData));
    const textAtBaseline = new Set(
      baselineData.nodes.filter((node) => node.rendered && node.text).map((node) => node.id),
    );

    const findings: RuleFinding[] = [];
    for (const observation of observations) {
      const data = read(observation, layout);
      const byId = indexById(data);
      const found = observation === baseline ? baselineOverflows : overflows(data, byId);

      for (const { node, container, rect, side, amount } of found.values()) {
        const fitsAtBaseline =
          !observation.state.isBaseline &&
          textAtBaseline.has(node.id) &&
          !baselineOverflows.has(node.id);
        const px = Math.round(amount);
        const box = container === node ? 'its own box' : 'its container';

        findings.push({
          state: observation.state,
          subject: nodeRef(node, byId),
          container: nodeRef(container, byId),
          message: `text extends ${px}px past the ${side} edge of ${box}`,
          confidence: fitsAtBaseline ? 'high' : 'medium',
          rect,
          magnitude: amount,
          data: { side, amount: px },
        });
      }
    }
    return findings;
  },
};
