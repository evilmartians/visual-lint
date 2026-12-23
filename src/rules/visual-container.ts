import type { LayoutNode } from '../collectors/layout.ts';

export const isRoot = (node: LayoutNode) => node.tag === 'html' || node.tag === 'body';
export const isOutOfFlow = (node: LayoutNode) =>
  node.position === 'absolute' || node.position === 'fixed';
const hasVisibleEdge = (node: LayoutNode) =>
  node.paints.border || node.paints.background || node.paints.shadow;

/**
 * The nearest element with a visible edge, from `start` upwards and including
 * it, or null if overflow cannot show.
 */
export function visualContainer(
  start: LayoutNode | undefined,
  byId: Map<number, LayoutNode>,
): LayoutNode | null {
  let current = start;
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
