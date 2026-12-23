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
  /** Structural signature: ancestor tags, then own tag and classes. */
  pattern: string;
  /** Not display: none, not hidden, not fully transparent. May have an empty box. */
  rendered: boolean;
  /** Rendered and with a non-empty box. */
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
  /**
   * The element's own text, without its descendants' text, or null.
   * `rect` bounds every line; `lineHeight` is the height of the tallest one.
   */
  text: { rect: Rect; lineHeight: number } | null;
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
  type Registry = {
    ids: WeakMap<Element, number>;
    selectors: WeakMap<Element, string>;
    next: number;
  };
  const holder = window as unknown as { __visualLint?: Registry };
  const registry = (holder.__visualLint ??= {
    ids: new WeakMap(),
    selectors: new WeakMap(),
    next: 1,
  });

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

  /** The shortest path of at least two steps that matches only this element. */
  const selectorOf = (element: Element): string => {
    const cached = registry.selectors.get(element);
    if (cached !== undefined) return cached;

    const parts: string[] = [];
    let current: Element | null = element;
    while (current && parts.length < 12) {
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
      if (parts.length >= 2 && document.querySelectorAll(parts.join(' > ')).length === 1) break;
      current = parent;
    }
    const selector = parts.join(' > ');
    registry.selectors.set(element, selector);
    return selector;
  };

  const labelOf = (element: Element): string => {
    const text =
      element.getAttribute('aria-label') ??
      element.getAttribute('alt') ??
      (element.textContent ?? '').replace(/\s+/g, ' ').trim();
    return text.length <= 60 ? text : '';
  };

  const textOf = (element: Element): LayoutNode['text'] => {
    const lines: DOMRect[] = [];
    const range = document.createRange();
    for (const child of element.childNodes) {
      if (child.nodeType !== Node.TEXT_NODE || !child.nodeValue?.trim()) continue;
      range.selectNodeContents(child);
      lines.push(...[...range.getClientRects()].filter((r) => r.width > 0 && r.height > 0));
    }
    if (lines.length === 0) return null;
    const left = Math.min(...lines.map((r) => r.left));
    const top = Math.min(...lines.map((r) => r.top));
    return {
      rect: {
        x: left + scrollX,
        y: top + scrollY,
        width: Math.max(...lines.map((r) => r.right)) - left,
        height: Math.max(...lines.map((r) => r.bottom)) - top,
      },
      lineHeight: Math.max(...lines.map((r) => r.height)),
    };
  };

  const SKIP = new Set(['SCRIPT', 'STYLE', 'NOSCRIPT', 'TEMPLATE', 'BR', 'WBR', 'HEAD']);
  const scrollX = window.scrollX;
  const scrollY = window.scrollY;
  const nodes: LayoutNode[] = [];

  const visit = (element: Element, parentId: number | null, tagPath: string): void => {
    if (SKIP.has(element.tagName)) return;

    const style = getComputedStyle(element);
    const box = element.getBoundingClientRect();
    const rendered = element.checkVisibility({
      visibilityProperty: true,
      opacityProperty: true,
    });
    const sides = ['Top', 'Right', 'Bottom', 'Left'] as const;
    const id = idOf(element);
    const tag = element.tagName.toLowerCase();
    const ownPath = tagPath ? `${tagPath}>${tag}` : tag;

    nodes.push({
      id,
      parentId,
      tag,
      selector: selectorOf(element),
      pattern: [ownPath, ...[...element.classList].sort()].join('.'),
      rendered,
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
      text: textOf(element),
    });

    // An SVG is one picture: its internals are not layout.
    if (element instanceof SVGElement) return;
    for (const child of element.children) visit(child, id, ownPath);
  };

  visit(document.documentElement, null, '');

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

export function nodeRef(node: LayoutNode, byId: Map<number, LayoutNode>): NodeRef {
  const ancestors: number[] = [];
  for (let id = node.parentId; id !== null; id = byId.get(id)?.parentId ?? null) ancestors.push(id);

  const ref: NodeRef = { id: node.id, selector: node.selector, ancestors, pattern: node.pattern };
  if (node.label) ref.label = node.label;
  return ref;
}

export function indexById(data: LayoutData): Map<number, LayoutNode> {
  return new Map(data.nodes.map((node) => [node.id, node]));
}
