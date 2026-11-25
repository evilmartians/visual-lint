import { viewportWidth } from '../axes/viewport-width.ts';
import { indexById, layout, nodeRef } from '../collectors/layout.ts';
import type { LayoutData, LayoutNode } from '../collectors/layout.ts';
import { read } from '../core/types.ts';
import type { Rule, RuleFinding } from '../core/types.ts';

// Heuristics and known gaps: docs/rules/element-protrusion.md

/** Overflow up to this many pixels is treated as rounding. */
const TOLERANCE = 1;

type Side = 'left' | 'right' | 'top' | 'bottom';

interface Protrusion {
  node: LayoutNode;
  container: LayoutNode;
  side: Side;
  amount: number;
}

const isRoot = (node: LayoutNode) => node.tag === 'html' || node.tag === 'body';
const isOutOfFlow = (node: LayoutNode) => node.position === 'absolute' || node.position === 'fixed';
const hasVisibleEdge = (node: LayoutNode) =>
  node.paints.border || node.paints.background || node.paints.shadow;

/** The nearest ancestor with a visible edge, or null if protrusion cannot show. */
function visualContainer(node: LayoutNode, byId: Map<number, LayoutNode>): LayoutNode | null {
  let current = node.parentId === null ? undefined : byId.get(node.parentId);
  while (current) {
    if (isRoot(current)) return null;
    // Clipped or scrollable content is cut off, not protruding.
    if (current.overflowX !== 'visible' || current.overflowY !== 'visible') return null;
    // A collapsed container still counts: its content is all outside it.
    if (current.rendered && hasVisibleEdge(current)) return current;
    // Whatever sits in an unpainted out-of-flow box was placed on purpose.
    if (isOutOfFlow(current)) return null;
    current = current.parentId === null ? undefined : byId.get(current.parentId);
  }
  return null;
}

function protrusions(data: LayoutData, byId: Map<number, LayoutNode>): Map<number, Protrusion> {
  const found = new Map<number, Protrusion>();

  for (const node of data.nodes) {
    if (!node.visible || isRoot(node) || isOutOfFlow(node) || node.transformed) continue;
    const container = visualContainer(node, byId);
    if (!container) continue;

    const a = node.rect;
    const b = container.rect;
    const over: [Side, number][] = [
      ['left', b.x - a.x],
      ['right', a.x + a.width - (b.x + b.width)],
    ];
    // Inline boxes routinely exceed their line vertically.
    if (node.display !== 'inline') {
      over.push(['top', b.y - a.y], ['bottom', a.y + a.height - (b.y + b.height)]);
    }
    const [side, amount] = over.reduce((worst, next) => (next[1] > worst[1] ? next : worst));
    if (amount > TOLERANCE) found.set(node.id, { node, container, side, amount });
  }

  // Keep the outermost protruding element per container.
  for (const [id, protrusion] of [...found]) {
    let ancestorId = protrusion.node.parentId;
    while (ancestorId !== null && ancestorId !== protrusion.container.id) {
      if (found.get(ancestorId)?.container.id === protrusion.container.id) {
        found.delete(id);
        break;
      }
      ancestorId = byId.get(ancestorId)?.parentId ?? null;
    }
  }
  return found;
}

export const elementProtrusion: Rule = {
  id: 'element-protrusion',
  description: 'An in-flow element extends past the edge of its visual container.',
  hint:
    'Usually a flex or grid row whose items cannot shrink or wrap any further: ' +
    'nowrap text, fixed widths, min-width, or flex-shrink: 0. Let the row wrap, ' +
    'let an item shrink or truncate (min-width: 0), or change the layout at this size.',
  collectors: [layout],
  axes: [viewportWidth],

  check({ observations, baseline }) {
    const baselineData = read(baseline, layout);
    const baselineProtrusions = protrusions(baselineData, indexById(baselineData));
    const visibleAtBaseline = new Set(
      baselineData.nodes.filter((node) => node.visible).map((node) => node.id),
    );

    const findings: RuleFinding[] = [];
    for (const observation of observations) {
      const data = read(observation, layout);
      const byId = indexById(data);
      const found = observation === baseline ? baselineProtrusions : protrusions(data, byId);

      for (const { node, container, side, amount } of found.values()) {
        const fitsAtBaseline =
          !observation.state.isBaseline &&
          visibleAtBaseline.has(node.id) &&
          !baselineProtrusions.has(node.id);
        const px = Math.round(amount);

        findings.push({
          state: observation.state,
          subject: nodeRef(node, byId),
          container: nodeRef(container, byId),
          message: `extends ${px}px past the ${side} edge of its container`,
          confidence: fitsAtBaseline ? 'high' : 'medium',
          rect: node.rect,
          magnitude: amount,
          data: { side, amount: px },
        });
      }
    }
    return findings;
  },
};
