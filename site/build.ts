// Builds the website into site/dist. Every screenshot comes from a real run of
// the linter: the build fails if a rule misses its example or reports the fix.
import { copyFile, mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import { chromium } from 'playwright';
import type { Browser } from 'playwright';
import { builtinRules, run, viewportWidth } from '../src/index.ts';
import type { Finding, Rect, Rule, TargetResult } from '../src/index.ts';
import { examples } from './examples.ts';
import type { Example } from './examples.ts';
import { renderPage } from './page.ts';
import type { RuleSection, Shot } from './page.ts';

const site = new URL('./', import.meta.url);
const dist = new URL('dist/', site);
const fonts = new URL('../node_modules/@fontsource-variable/', site);

/** Loads the example page with the given HTML in place of its own. */
async function lint(browser: Browser, url: string, html: string): Promise<TargetResult> {
  const result = await run({
    source: {
      id: 'example',
      targets: async () => [
        {
          id: url,
          async open(page) {
            await page.goto(url);
            await page.setContent(html);
          },
        },
      ],
    },
    rules: builtinRules,
    browser,
  });
  return result.targets[0];
}

/** Captures the page at its full scroll width, so sideways overflow is visible. */
async function shoot(browser: Browser, url: string, html: string, width: number, file: string): Promise<Shot> {
  const page = await browser.newPage({ viewport: { width, height: 100 }, deviceScaleFactor: 2 });
  try {
    await page.goto(url);
    await page.setContent(html);
    await page.evaluate(async () => {
      await document.fonts.ready;
    });
    const size = await page.evaluate(() => ({
      width: document.documentElement.scrollWidth,
      height: document.documentElement.scrollHeight,
    }));
    await page.screenshot({ path: new URL(file, dist).pathname, fullPage: true, omitBackground: true });
    return { file, ...size };
  } finally {
    await page.close();
  }
}

/** The linter's message as a sentence. Most messages leave out the element, so name it. */
function sentence({ message, subject }: Finding): string {
  if (!message.startsWith('extends')) return message[0].toUpperCase() + message.slice(1);
  const name = subject?.selector.split(' > ').at(-1) ?? 'The page';
  return `${name} ${message}`;
}

async function buildSection(browser: Browser, rule: Rule, example: Example): Promise<RuleSection> {
  const url = new URL(`examples/${rule.id}.html`, site);
  const before = await readFile(url, 'utf8');
  if (before.split(example.remove).length !== 2) {
    throw new Error(`${rule.id}: the text to replace must occur exactly once in ${url.pathname}`);
  }
  const after = before.replace(example.remove, () => example.add);

  const broken = await lint(browser, url.href, before);
  // Groups are what the linter reports; consequences of the same defect are fine.
  if (broken.groups.length !== 1 || broken.groups[0].ruleId !== rule.id) {
    const found = broken.groups.map((g) => g.ruleId).join(', ') || 'nothing';
    throw new Error(`${rule.id}: the example must be reported once, by this rule; found ${found}`);
  }
  const issue = broken.groups[0].issues[0];
  const finding = issue.findings.find((f) => f.state.values[viewportWidth.id] === example.width);
  if (!finding?.rect) {
    throw new Error(`${rule.id}: nothing to mark at ${example.width}px`);
  }

  const fixed = await lint(browser, url.href, after);
  if (fixed.issues.length > 0) {
    throw new Error(`${rule.id}: the fixed example is still reported: ${fixed.issues[0].message}`);
  }

  const mark: Rect = finding.rect;
  return {
    rule,
    example,
    message: sentence(finding),
    mark,
    before: await shoot(browser, url.href, before, example.width, `${rule.id}-before.png`),
    after: await shoot(browser, url.href, after, example.width, `${rule.id}-after.png`),
  };
}

await rm(dist, { recursive: true, force: true });
await mkdir(dist, { recursive: true });

const browser = await chromium.launch();
try {
  const sections: RuleSection[] = [];
  for (const rule of builtinRules) {
    const example = examples[rule.id];
    if (!example) throw new Error(`${rule.id} has no example. Add one to site/examples.ts`);
    sections.push(await buildSection(browser, rule, example));
  }
  await writeFile(new URL('index.html', dist), renderPage(sections));
  await copyFile(new URL('style.css', site), new URL('style.css', dist));
  await copyFile(new URL('inter/files/inter-latin-wght-normal.woff2', fonts), new URL('inter.woff2', dist));
  await copyFile(
    new URL('martian-mono/files/martian-mono-latin-wght-normal.woff2', fonts),
    new URL('martian-mono.woff2', dist),
  );

  // The website should pass its own linter.
  const index = new URL('index.html', dist);
  const own = await lint(browser, index.href, await readFile(index, 'utf8'));
  if (own.issues.length > 0) {
    const list = own.issues.map((i) => `${i.subject?.selector}: ${i.message} at ${i.where[viewportWidth.id]}`);
    throw new Error(`The website has layout issues:\n${list.join('\n')}`);
  }
  console.log(`Built ${sections.length} rules into ${dist.pathname}`);
} finally {
  await browser.close();
}
