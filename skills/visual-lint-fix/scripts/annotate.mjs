#!/usr/bin/env node
// Screenshots of a page with the elements of a visual-lint report outlined and
// numbered as in the report.
//
//   node annotate.mjs --report before.json --url http://localhost:3000/page \
//     --out shots --kind before [--widths 360,520] [--height 700] [--wait-for <selector>]
//
// --kind before  the whole width of the page is shown; the part past the right
//                edge of the viewport is shaded, and every reported element is
//                outlined in red with "<issue number> · +<px past the viewport>".
// --kind after   the viewport only, the same elements outlined in green.
//
// Use the report of the first ("before") run for both kinds, so the numbers and
// the widths match. Without --widths, up to four widths are chosen from the
// report: where each issue is worst and the widest window it still shows in.
//
// Playwright is loaded from the visual-lint checkout: the one this script is in,
// else $VISUAL_LINT_DIR, else the directory of the `visual-lint` command on PATH.

import { createRequire } from "node:module";
import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, realpathSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { parseArgs } from "node:util";

const { values: opt } = parseArgs({
  options: {
    report: { type: "string" },
    url: { type: "string" },
    out: { type: "string", default: "shots" },
    kind: { type: "string", default: "before" },
    widths: { type: "string" },
    height: { type: "string", default: "700" },
    "wait-for": { type: "string" },
  },
});
if (!opt.report || !opt.url || !["before", "after"].includes(opt.kind)) {
  console.error("usage: annotate.mjs --report <json> --url <url> --kind before|after [--out dir] [--widths a,b] [--height px] [--wait-for selector]");
  process.exit(2);
}

function loadPlaywright() {
  // skills/visual-lint-fix/scripts/annotate.mjs, three directories below the checkout
  const dirs = [path.resolve(path.dirname(realpathSync(fileURLToPath(import.meta.url))), "../../..")];
  if (process.env.VISUAL_LINT_DIR) dirs.push(process.env.VISUAL_LINT_DIR);
  try {
    const bin = realpathSync(execFileSync("which", ["visual-lint"], { encoding: "utf8" }).trim());
    for (let d = path.dirname(bin), i = 0; i < 4; d = path.dirname(d), i++) dirs.push(d);
  } catch {}
  dirs.push(process.cwd());
  for (const dir of dirs) {
    if (!existsSync(path.join(dir, "node_modules", "playwright"))) continue;
    return createRequire(path.join(dir, "package.json"))("playwright");
  }
  console.error("annotate: playwright not found. Run `pnpm install` in the visual-lint checkout, or set VISUAL_LINT_DIR to one that has its dependencies.");
  process.exit(2);
}

const report = JSON.parse(readFileSync(opt.report, "utf8"));
const target = report.targets.find((t) => t.target.id === opt.url) ?? report.targets[0];
if (report.targets.length > 1 && target.target.id !== opt.url) console.error(`annotate: ${opt.url} is not in the report; using the issues of ${target.target.id}`);
const groups = target.groups;
const widthOf = (state) => Number(/viewport-width=(\d+)px/.exec(state)?.[1]);
const widths = opt.widths
  ? opt.widths.split(",").map(Number)
  : pick(
      [...new Set(groups.flatMap((g) => [widthOf(g.worstState), Math.max(...g.states.map(widthOf))]).filter(Boolean))].sort((a, b) => a - b),
      4,
    );
if (widths.length === 0) {
  console.error("annotate: the report has no issues, so there is nothing to outline. Pass --widths to take plain screenshots.");
  process.exit(1);
}
const HEIGHT = Number(opt.height);

/** At most `n` of the sorted `list`, spread evenly, with its first and last. */
function pick(list, n) {
  if (list.length <= n) return list;
  return [...new Set(Array.from({ length: n }, (_, i) => list[Math.round((i * (list.length - 1)) / (n - 1))]))];
}
mkdirSync(opt.out, { recursive: true });

const { chromium } = loadPlaywright();
const browser = await chromium.launch();
for (const w of widths) {
  const marks = groups.flatMap((g, i) =>
    g.states.includes(`viewport-width=${w}px`)
      ? [...g.issues.map((x) => x.subject), ...g.similar].map((s) => ({ n: i + 1, selector: s.selector }))
      : [],
  );
  const page = await browser.newPage({ viewport: { width: w, height: HEIGHT }, deviceScaleFactor: 2 });
  await page.goto(opt.url, { waitUntil: "networkidle" });
  if (opt["wait-for"]) await page.waitForSelector(opt["wait-for"]);
  const result = await page.evaluate(
    ({ marks, w, kind, HEIGHT }) => {
      const scrollW = document.documentElement.scrollWidth;
      const color = kind === "before" ? "#cf222e" : "#1a7f37";
      const layer = document.createElement("div");
      layer.style.cssText =
        "position:absolute;left:0;top:0;width:0;height:0;z-index:2147483647;pointer-events:none;font:600 11px/16px -apple-system,Helvetica,Arial,sans-serif";
      const box = (css, text) => {
        const el = document.createElement("div");
        el.style.cssText = "position:absolute;box-sizing:border-box;" + css;
        if (text) el.textContent = text;
        layer.append(el);
      };
      if (kind === "before" && scrollW > w) {
        box(`left:${w}px;top:0;width:${scrollW - w}px;height:${HEIGHT}px;background:repeating-linear-gradient(135deg,rgba(207,34,46,.10) 0 8px,rgba(207,34,46,.04) 8px 16px)`);
        box(`left:${w - 1}px;top:0;width:0;height:${HEIGHT}px;border-left:2px dashed ${color}`);
        box(
          `left:${w + 8}px;top:${HEIGHT - 34}px;padding:2px 8px;border-radius:4px;background:${color};color:#fff;white-space:nowrap`,
          `← viewport ends here (${w}px) · ${scrollW - w}px of the page is off screen →`,
        );
      }
      const taken = [];
      let drawn = 0;
      let missing = 0;
      for (const m of marks) {
        let el = null;
        try {
          el = document.querySelector(m.selector);
        } catch {}
        if (!el) {
          missing++;
          continue;
        }
        const r = el.getBoundingClientRect();
        if (r.top > HEIGHT || r.bottom < 0) continue;
        drawn++;
        box(
          `left:${r.left - 3}px;top:${r.top - 3}px;width:${r.width + 6}px;height:${r.height + 6}px;border:2px solid ${color};border-radius:5px;background:${kind === "before" ? "rgba(207,34,46,.10)" : "transparent"}`,
        );
        const over = Math.round(r.right - w);
        const text = kind === "before" && over > 0 ? `${m.n} · +${over}px` : `${m.n}`;
        const width = text.length * 6.6 + 12;
        const limit = kind === "before" ? Math.max(scrollW, w) : w;
        const left = Math.max(0, Math.min(r.left - 3, limit - width));
        let top = r.top - 20 >= 0 ? r.top - 20 : r.bottom + 4;
        // a badge that would cover another one goes below its element
        if (taken.some((t) => Math.abs(t.top - top) < 16 && left < t.left + t.width && t.left < left + width)) top = r.bottom + 4;
        taken.push({ left, top, width });
        box(`left:${left}px;top:${top}px;width:${width}px;height:16px;text-align:center;border-radius:4px;background:${color};color:#fff;white-space:nowrap`, text);
      }
      document.body.append(layer);
      return { scrollW, drawn, missing };
    },
    { marks, w, kind: opt.kind, HEIGHT },
  );
  const width = opt.kind === "before" ? Math.max(result.scrollW, w) : w;
  const file = path.join(opt.out, `${opt.kind}-${w}.png`);
  await page.screenshot({ path: file, fullPage: true, clip: { x: 0, y: 0, width, height: HEIGHT } });
  // One JSON line per screenshot: the pull request body needs the image widths to show both kinds at one scale.
  console.log(JSON.stringify({ file, kind: opt.kind, viewport: w, imageWidth: width, pageWidth: result.scrollW, outlined: result.drawn, notFound: result.missing }));
  await page.close();
}
await browser.close();
