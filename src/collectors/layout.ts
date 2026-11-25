import type { Collector, NodeRef, Rect } from '../core/types.ts';

export interface LayoutNode {
  /** Stable across the states of one target. */
  id: number;
  parentId: number | null;
  tag: string;
  selector: string;
  /** Short visible text, or "". */
  label: string;
  /** Border box in page coordinates. */
  rect: Rect;
  /** Rendered, not hidden, and with a non-empty box. */
  visible: boolean;
  display: string;
  position: string;
  overflowX: string;
  overflowY: string;
  transformed: boolean;
  /** What gives the element a visible edge. */
  paints: { border: boolean; background: boolean; shadow: boolean };
  scrollWidth: number;
  scrollHeight: number;
  clientWidth: number;
  clientHeight: number;
}

export interface LayoutData {
  viewport: { width: number; height: number };
  /** Sizes of the root scrolling box. clientWidth excludes a scrollbar. */
  document: { scrollWidth: number; scrollHeight: number; clientWidth: number; clientHeight: number };
  /** In document order: a parent always comes before its children. */
  nodes: LayoutNode[];
}

/**
 * Runs in the page. Must be self-contained: it cannot reference anything
 * outside its own body.
 */
function collectLayout(): LayoutData {
  type Registry = { ids: WeakMap<Element, number>; next: number };
  const holder = window as unknown as { __visualLint?: Registry };
  const registry = (holder.__visualLint ??= { ids: new WeakMap(), next: 1 });

  const idOf = (element: Element): number => {
    let id = registry.ids.get(element);
    if (id === undefined) {
      id = registry.next++;
      registry.ids.set(element, id);
    }
    return id;
  };

  const isTransparent = (color: string): boolean =>
    color === 'transparent' || /^rgba\(.*,\s*0\)$/.test(color) || /\/\s*0\)$/.test(color);

  const selectorOf = (element: Element): string => {
    const parts: string[] = [];
    let current: Element | null = element;
    while (current && parts.length < 4) {
      if (current === document.documentElement || current === document.body) {
        if (parts.length === 0) parts.unshift(current.tagName.toLowerCase());
        break;
      }
      if (current.id) {
        parts.unshift(`#${CSS.escape(current.id)}`);
        break;
      }
      let part = current.tagName.toLowerCase();
      part += [...current.classList]
        .slice(0, 2)
        .map((name) => `.${CSS.escape(name)}`)
        .join('');
      const parent: Element | null = current.parentElement;
      if (parent) {
        const alike = [...parent.children].filter((sibling) => sibling.matches(part));
        if (alike.length > 1) {
          part += `:nth-child(${[...parent.children].indexOf(current) + 1})`;
        }
      }
      parts.unshift(part);
      current = parent;
    }
    return parts.join(' > ');
  };

  const labelOf = (element: Element): string => {
    const text =
      element.getAttribute('aria-label') ??
      element.getAttribute('alt') ??
      (element.textContent ?? '').replace(/\s+/g, ' ').trim();
    return text.length <= 60 ? text : '';
  };

  const SKIP = new Set(['SCRIPT', 'STYLE', 'NOSCRIPT', 'TEMPLATE', 'BR', 'WBR', 'HEAD']);
  const scrollX = window.scrollX;
  const scrollY = window.scrollY;
  const nodes: LayoutNode[] = [];

  const visit = (element: Element, parentId: number | null): void => {
    if (SKIP.has(element.tagName)) return;

    const style = getComputedStyle(element);
    const box = element.getBoundingClientRect();
    const rendered = element.checkVisibility({
      visibilityProperty: true,
      opacityProperty: true,
    });
    const sides = ['Top', 'Right', 'Bottom', 'Left'] as const;
    const id = idOf(element);

    nodes.push({
      id,
      parentId,
      tag: element.tagName.toLowerCase(),
      selector: selectorOf(element),
      label: labelOf(element),
      rect: { x: box.x + scrollX, y: box.y + scrollY, width: box.width, height: box.height },
      visible: rendered && box.width > 0 && box.height > 0,
      display: style.display,
      position: style.position,
      overflowX: style.overflowX,
      overflowY: style.overflowY,
      transformed: style.transform !== 'none',
      paints: {
        border: sides.some(
          (side) =>
            parseFloat(style[`border${side}Width`]) > 0 &&
            style[`border${side}Style`] !== 'none' &&
            style[`border${side}Style`] !== 'hidden' &&
            !isTransparent(style[`border${side}Color`]),
        ),
        background: !isTransparent(style.backgroundColor) || style.backgroundImage !== 'none',
        shadow: style.boxShadow !== 'none',
      },
      scrollWidth: element.scrollWidth,
      scrollHeight: element.scrollHeight,
      clientWidth: element.clientWidth,
      clientHeight: element.clientHeight,
    });

    // An SVG is one picture: its internals are not layout.
    if (element instanceof SVGElement) return;
    for (const child of element.children) visit(child, id);
  };

  visit(document.documentElement, null);

  const root = document.documentElement;
  return {
    viewport: { width: window.innerWidth, height: window.innerHeight },
    document: {
      scrollWidth: root.scrollWidth,
      scrollHeight: root.scrollHeight,
      clientWidth: root.clientWidth,
      clientHeight: root.clientHeight,
    },
    nodes,
  };
}

/** Every element's box and the styles that matter for layout. */
export const layout: Collector<LayoutData> = {
  id: 'layout',
  collect: (page) => page.evaluate(collectLayout),
};

export function nodeRef(node: LayoutNode): NodeRef {
  return node.label
    ? { id: node.id, selector: node.selector, label: node.label }
    : { id: node.id, selector: node.selector };
}

export function indexById(data: LayoutData): Map<number, LayoutNode> {
  return new Map(data.nodes.map((node) => [node.id, node]));
}
