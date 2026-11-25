import { viewportWidth } from '../axes/viewport-width.ts';
import { indexById, layout, nodeRef } from '../collectors/layout.ts';
import type { LayoutData, LayoutNode } from '../collectors/layout.ts';
import { read } from '../core/types.ts';
import type { Rule, RuleFinding } from '../core/types.ts';

// Heuristics and known gaps: docs/rules/viewport-protrusion.md

/** Overflow up to this many pixels is treated as rounding. */
const TOLERANCE = 1;

const isRoot = (node: LayoutNode) => node.tag === 'html' || node.tag === 'body';
const right = (node: LayoutNode) => node.rect.x + node.rect.width;

/** How far the page scrolls sideways, or 0 if it does not. */
function horizontalScroll(data: LayoutData): number {
  const rootHidesOverflow = data.nodes.some(
    (node) => isRoot(node) && (node.overflowX === 'hidden' || node.overflowX === 'clip'),
  );
  if (rootHidesOverflow) return 0;
  const amount = data.document.scrollWidth - data.document.clientWidth;
  return amount > TOLERANCE ? amount : 0;
}

/** The outermost elements whose right edge is past the viewport. */
function culprits(data: LayoutData, byId: Map<number, LayoutNode>): LayoutNode[] {
  const edge = data.document.clientWidth + TOLERANCE;
  const flagged = new Set<number>();
  /** Elements with a flagged ancestor, however far up. */
  const covered = new Set<number>();

  // Nodes are in document order, so a parent is decided before its children.
  const clipped = new Set<number>();
  for (const node of data.nodes) {
    const parent = node.parentId === null ? undefined : byId.get(node.parentId);
    if (parent && (clipped.has(parent.id) || (!isRoot(parent) && parent.overflowX !== 'visible'))) {
      clipped.add(node.id);
      continue;
    }
    if (parent && (flagged.has(parent.id) || covered.has(parent.id))) covered.add(node.id);
    if (isRoot(node) || !node.visible || node.position === 'fixed') continue;
    if (right(node) > edge) flagged.add(node.id);
  }

  return data.nodes.filter((node) => flagged.has(node.id) && !covered.has(node.id));
}

export const viewportProtrusion: Rule = {
  id: 'viewport-protrusion',
  description: 'The page scrolls sideways because something is wider than the viewport.',
  hint:
    'Usually a fixed width, a long unbreakable string, a wide table or image, or a ' +
    'row that cannot wrap. Constrain it with max-width: 100%, allow it to wrap or ' +
    'shrink, or give it its own scroll container (overflow-x: auto).',
  collectors: [layout],
  axes: [viewportWidth],

  check({ observations, baseline }) {
    const scrollsAtBaseline = horizontalScroll(read(baseline, layout)) > 0;

    const findings: RuleFinding[] = [];
    for (const observation of observations) {
      const data = read(observation, layout);
      const scroll = horizontalScroll(data);
      if (scroll === 0) continue;

      const confidence =
        !observation.state.isBaseline && !scrollsAtBaseline ? 'high' : 'medium';
      const byId = indexById(data);
      const found = culprits(data, byId);

      if (found.length === 0) {
        findings.push({
          state: observation.state,
          message: `the page scrolls sideways by ${Math.round(scroll)}px; no single element was identified as the cause`,
          confidence,
          magnitude: scroll,
        });
        continue;
      }

      for (const node of found) {
        const amount = right(node) - data.document.clientWidth;
        const px = Math.round(amount);
        findings.push({
          state: observation.state,
          subject: nodeRef(node, byId),
          message: `extends ${px}px past the right edge of the viewport, so the page scrolls sideways`,
          confidence,
          rect: node.rect,
          magnitude: amount,
          data: { amount: px },
        });
      }
    }
    return findings;
  },
};
