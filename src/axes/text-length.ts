import type { Axis } from '../core/types.ts';

// What is lengthened and why: docs/decisions/0014-long-text.md

export type TextLength = 'original' | 'long';

/**
 * Runs in the page. Must be self-contained: it cannot reference anything
 * outside its own body.
 */
function setTextLength(value: TextLength): void {
  type Swap = { original: string; long: string };
  const holder = window as unknown as { __visualLintText?: Map<Text, Swap> };
  const swaps = (holder.__visualLintText ??= new Map());

  // Put the original text back, unless the page has changed it since.
  for (const [node, swap] of swaps) {
    if (node.nodeValue === swap.long) node.nodeValue = swap.original;
  }
  swaps.clear();
  if (value === 'original') return;

  const PATH_LENGTH = 90;
  const NAME_LENGTH = 40;
  const NAME_WORDS = ['With', 'Additional', 'Details', 'And', 'Inline', 'Actions', 'For', 'Customers'];
  const FOLDERS = ['components', 'shared', 'navigation', 'settings', 'overview'];
  const KNOWN_EXTENSION =
    /\.(?:[cm]?[jt]sx?|json|md|mdx|html?|s?css|less|vue|svelte|py|rb|go|rs|java|kt|swift|php|cs|cpp|[ch]|sh|sql|ya?ml|toml|xml|csv|txt|log|pdf|docx?|xlsx?|pptx?|png|jpe?g|gif|svg|webp|mp[34]|zip)$/i;

  const longName = (name: string): string => {
    const dot = name.lastIndexOf('.');
    let stem = dot > 0 ? name.slice(0, dot) : name;
    const extension = dot > 0 ? name.slice(dot) : '';
    for (const word of NAME_WORDS) {
      if (stem.length + word.length + extension.length > NAME_LENGTH) break;
      stem += word;
    }
    return stem + extension;
  };

  const longPath = (path: string): string => {
    const slash = path.lastIndexOf('/');
    let folders = path.slice(0, slash + 1);
    const name = longName(path.slice(slash + 1));
    for (let i = 0; folders.length + name.length < PATH_LENGTH; i++) {
      folders += `${FOLDERS[i % FOLDERS.length]}/`;
    }
    return folders + name;
  };

  /** The longer version of a file path, file name or URL, or null for other text. */
  const lengthen = (text: string): string | null => {
    if (text.length >= PATH_LENGTH || /\s/.test(text)) return null;
    if (/^(?:https?:\/\/|www\.)[^/?#]+(?:\/[^?#]*)?$/i.test(text)) {
      const afterScheme = text.indexOf('//') + 2;
      return longPath(text.indexOf('/', afterScheme) === -1 ? `${text}/` : text);
    }
    // A path may point at a line: "src/app.ts:12", "src/app.ts:12-20".
    const line = /:\d+(?:[-:]\d+)?$/.exec(text)?.[0] ?? '';
    const file = text.slice(0, text.length - line.length);
    if (/^(?:[\w@.~-]*\/)+[\w@.-]+\.[a-z]\w{0,7}$/i.test(file)) return longPath(file) + line;
    if (/^[\w@-][\w@.-]*$/.test(file) && KNOWN_EXTENSION.test(file)) return longName(file) + line;
    return null;
  };

  const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  for (let node = walker.nextNode() as Text | null; node; node = walker.nextNode() as Text | null) {
    const original = node.nodeValue ?? '';
    const text = original.trim();
    const long = text && lengthen(text);
    if (!long || long === text) continue;
    if (node.parentElement?.closest('pre, script, style, noscript, textarea, svg, [contenteditable]')) continue;
    swaps.set(node, { original, long: original.replace(text, () => long) });
  }
  for (const [node, swap] of swaps) node.nodeValue = swap.long;
}

/** File paths, file names and URLs as the page has them, and much longer. */
export const textLength: Axis<TextLength> = {
  id: 'text-length',
  baseline: 'original',
  values: ['long'],
  apply: (page, value) => page.evaluate(setTextLength, value),
  format: (value) => value,
  summarize: (present) =>
    !present.includes('long')
      ? 'only the original text'
      : present.includes('original')
        ? 'original and long'
        : 'only with long file paths or URLs',
};
