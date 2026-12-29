import type { Rect, Rule } from '../src/index.ts';
import type { Example } from './examples.ts';

/** A screenshot. Sizes are in CSS pixels. */
export interface Shot {
  file: string;
  width: number;
  height: number;
}

export interface RuleSection {
  rule: Rule;
  example: Example;
  /** What the linter said about the example at the screenshot's width. */
  message: string;
  /** Widths where the linter reports the example. */
  where: string;
  /** The reported element, in the coordinates of the "before" screenshot. */
  mark: Rect;
  before: Shot;
  after: Shot;
}

const REPO = 'https://github.com/evilmartians/visual-lint';

function escape(text: string): string {
  return text.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!);
}

const percent = (part: number, whole: number) => `${((part / whole) * 100).toFixed(3)}%`;

/** An outlined circle with the given path inside. */
const icon = (path: string) =>
  `<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="10"/><path d="${path}"/></svg>`;

/** Room around an example that has no space of its own, in CSS pixels. */
const MARGIN = 24;

/** Both screenshots of a pair are drawn on a canvas of the same size, so their scales match. */
function renderShot(shot: Shot, content: { width: number; height: number }, viewport: number, alt: string, mark?: Rect): string {
  // When the page scrolls sideways, show the screen itself, and what hangs off it.
  const scrolls = content.width > viewport;
  const margin = scrolls ? MARGIN : 0;
  const canvas = { width: content.width + margin * 2, height: content.height + margin * 2 };
  const box = (x: number, y: number, width: number, height: number) =>
    `left:${percent(x + margin, canvas.width)};top:${percent(y + margin, canvas.height)};` +
    `width:${percent(width, canvas.width)};height:${percent(height, canvas.height)}`;
  const layers = [
    scrolls && `<span class="screen" style="${box(0, 0, viewport, content.height)}"></span>`,
    `<img src="${shot.file}" width="${shot.width}" height="${shot.height}" style="${box(0, 0, shot.width, shot.height)}" alt="${escape(alt)}">`,
    scrolls && `<span class="offscreen" style="${box(viewport, 0, content.width - viewport, content.height)}">Off screen</span>`,
    mark && `<span class="mark" style="${box(mark.x, mark.y, mark.width, mark.height)}"></span>`,
  ];
  return `<div class="shot" style="aspect-ratio:${canvas.width}/${canvas.height}">
            ${layers.filter(Boolean).join('\n            ')}
          </div>`;
}

/** The changed lines of the fix, with unchanged lines as context. */
function renderDiff({ selector, remove, add }: Example): string {
  const lines = (text: string) => text.split('\n').map((line) => line.trim());
  const removed = lines(remove);
  const added = lines(add);
  const row = (sign: string, text: string, tag?: string) => {
    const line = escape(`${sign} ${text}`);
    return tag ? `<${tag}>${line}</${tag}>` : line;
  };
  return [
    row(' ', `${selector} {`),
    ...removed.filter((line) => !added.includes(line)).map((line) => row('-', `  ${line}`, 'del')),
    ...added.map((line) => (removed.includes(line) ? row(' ', `  ${line}`) : row('+', `  ${line}`, 'ins'))),
    row(' ', '}'),
  ].join('\n');
}

function renderSection({ rule, example, message, where, mark, before, after }: RuleSection): string {
  const canvas = {
    width: Math.max(before.width, after.width),
    height: Math.max(before.height, after.height),
  };
  return `
    <section id="${rule.id}">
      <header>
        <h2>${escape(example.title)}</h2>
        <p>${rule.id}</p>
      </header>
      <div class="pair">
        <figure class="before">
          <h3>${icon('m15 9-6 6m0-6 6 6')}Before</h3>
          ${renderShot(before, canvas, example.width, example.before, mark)}
          <figcaption>${escape(example.before)}</figcaption>
        </figure>
        <figure class="after">
          <h3>${icon('m8.5 12.5 2.5 2.5 5-5.5')}After</h3>
          ${renderShot(after, canvas, example.width, example.after)}
          <figcaption>${escape(example.after)}</figcaption>
        </figure>
      </div>
      <div class="pair">
        <div>
          <h3>What the linter says</h3>
          <p class="message">${escape(message)}</p>
          <p class="meta">Reported at ${escape(where)}. Shown at ${example.width}px.</p>
          <p class="meta"><a href="${REPO}/blob/main/docs/rules/${rule.id}.md">How ${rule.id} works</a></p>
        </div>
        <div>
          <h3>CSS fix</h3>
          <pre><code>${renderDiff(example)}</code></pre>
        </div>
      </div>
    </section>`;
}

export function renderPage(sections: RuleSection[]): string {
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>visual-lint rules</title>
<meta name="description" content="See how visual-lint spots layout problems at different screen widths and how to fix them with CSS.">
<link rel="stylesheet" href="style.css">
</head>
<body>
  <div class="top">
    <a class="github" href="${REPO}">GitHub</a>
    <h1>visual-lint</h1>
    <p>visual-lint checks your page in a real browser at different screen widths. See which layout problems it catches and how to fix them with CSS.</p>
  </div>
  <main>${sections.map(renderSection).join('\n')}
  </main>
  <footer>
    <p>visual-lint captured these screenshots while checking the examples. <a href="${REPO}#readme">Set it up</a> for your own pages, or run it in <a href="${REPO}#use-in-another-projects-github-actions">GitHub Actions</a>.</p>
    <p>Made by <a href="https://evilmartians.com">Evil Martians</a>.</p>
  </footer>
</body>
</html>
`;
}
