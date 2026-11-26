---
name: visual-lint-fix
description: Run evilmartians/visual-lint on pages of the project's running app, fix the layout defects it reports (elements sticking out of the viewport or of their container at some viewport widths), re-run it until the report is clean, and open a pull request with the before and after reports and annotated screenshots where every reported element is outlined and numbered. Use whenever the user mentions visual-lint or visual lint, asks to check or fix a page for visual, layout, overflow, horizontal-scroll or responsive problems with the linter, wants a "visual-lint PR", or wants screenshots that highlight the linter's violations, even if they ask for only one of these steps.
---

# visual-lint: find, fix, show

visual-lint opens a page in Chromium at a range of viewport widths and reports elements that stick out of the viewport or of their container. This skill is the whole loop around it: lint, take "before" screenshots, fix, lint again, take "after" screenshots, open a pull request that shows the difference.

Do only the part the user asked for. "Check the page" stops after step 2; "highlight the violations" is steps 1 to 3; a pull request needs all of them.

Paths below are relative to this skill's directory.

## 0. Find the linter

This skill lives in the linter's repository, at `skills/visual-lint-fix/`. When it is read from a checkout (directly or through a symlink), the linter is two directories up from the skill's real path: that directory is `$VISUAL_LINT_DIR` in the commands below. Resolve the symlink first (`realpath`).

If the skill was copied somewhere else, look for the linter in this order:

1. a `visual-lint` command on `PATH`;
2. `$VISUAL_LINT_DIR` in the environment;
3. a checkout next to the project or where the user says it is.

If there is none, ask before cloning: `gh repo clone evilmartians/visual-lint <dir>`. The repository is private and is not an npm package.

The checkout needs Node 24 or later and its dependencies: `pnpm install` and `pnpm exec playwright install chromium` in it, once. Run the linter as `node $VISUAL_LINT_DIR/src/cli.ts`. The screenshot script loads Playwright from the checkout it is in, or from `$VISUAL_LINT_DIR`.

`node $VISUAL_LINT_DIR/src/cli.ts --help` lists the options. The ones that matter here: `--output json=<file>` (also write the JSON report), `--widths min:max:step`, `--min-confidence`.

## 1. Serve the page in a known state

- Start the project's server the way the project does (its dev script, or its build plus serve command) on a port that is free, with data that does not change between runs: a fixture, a seed. The before and after runs are only comparable if the page shows the same content.
- Keep the server for the whole loop. If it serves a build, rebuild after every fix.
- Stop it at the end with the project's own stop command or by the PID you started. Do not kill by port: something else of the user's may listen there.

## 2. Lint and keep the first report

```sh
node $VISUAL_LINT_DIR/src/cli.ts <url> --output json=<work>/before.json > <work>/before.txt
```

Exit code 1 means issues were found, 2 means the linter itself failed. Keep both files untouched until the end: the pull request quotes the text, and the screenshots are drawn from the JSON. `<work>` is a scratch directory outside the repository.

If there are no issues, say so and stop.

## 3. Take the "before" screenshots now

Before changing any code, while the page is still broken:

```sh
node scripts/annotate.mjs --report <work>/before.json --url <url> --out <work>/shots --kind before
```

Each image shows the whole width of the page, with the part past the viewport shaded and every reported element outlined in red and labelled `<issue number> · +<px past the viewport>`. The numbers are the ones in `before.txt`. Without `--widths` it picks up to four widths from the report (where each issue is worst, and the widest window it still shows in); each line it prints is one screenshot with its `viewport` and `imageWidth`, which step 6 needs. `--wait-for <selector>` helps when the page renders after load.

Look at one of the images before moving on. Taking these later means checking the old code out again, so do not skip it.

## 4. Fix the causes

Read the report's hints, then the CSS and markup of the reported elements. The usual fix is to let a row wrap, let an item shrink (`min-width: 0`), or change the layout below a breakpoint.

- Do not hide a defect with `overflow: hidden` or by removing content. The linter would pass and the user would lose part of the interface.
- A bar that wraps changes height. Look for what depends on its old height: sticky offsets (`top: var(--header-h)`), `scroll-margin`, and scripts that measure it. Either keep those in step or make the bar non-sticky where it wraps.
- `overflow-x: auto` on a bar clips menus that drop out of it.
- A fix at one width can break another. That is what the next step is for.

## 5. Lint again, in rounds

After each round of fixes, rebuild if needed and run the linter again, writing to `after.json` and `after.txt`. Count the rounds and what each one left.

- Stop when the report is clean. Then run once with `--min-confidence low`: new low-confidence issues the fix introduced are worth a look.
- Stop and tell the user when a round does not lower the number of issues, when an issue that was fixed comes back (a cycle: fix A breaks B, fix B breaks A), or after five rounds. Say which issues are involved. Some overflows are intentional, and the linter has no way to suppress them yet.

Then run the project's type check and tests. Layout fixes can move things the end-to-end tests click on.

## 6. Take the "after" screenshots

With the same report as in step 3, so the same elements at the same widths are outlined, now in green:

```sh
node scripts/annotate.mjs --report <work>/before.json --url <url> --out <work>/shots --kind after
```

Look at them. The linter confirms that nothing sticks out; only a look tells whether the result is a layout someone would want. If something is ugly, go back to step 4.

## 7. Open the pull request

Committing, pushing and opening a pull request are visible to others: do them when the user asked for a pull request, otherwise show the screenshots and the reports and ask.

1. Commit the fixes on a branch of their own, from the branch the work started on. Name it after the user's convention, or `visual-lint-fixes` (not `visual-lint/fixes` if a `visual-lint` branch exists: git cannot hold both).
2. Put the screenshots on a separate branch, so they are neither in the diff nor on an outside image host:

   ```sh
   scripts/publish-shots.sh <work>/shots <fix branch>-screenshots
   ```

   It prints a base URL. An image is `<base>/before-520.png?raw=true`.
3. Write the body to a file and create the pull request with `gh pr create --body-file`. To change the body later, use `gh api -X PATCH repos/<owner>/<repo>/pulls/<n> -F body=@<file>`: `gh pr edit` fails on repositories that still have classic projects.

Body, in this order:

```markdown
Fixes for layout issues that visual-lint found on <pages> at <short sha>.

## What changed
One bullet per fix: which part of the page, below which width, what it does now.

## To review
What the linter cannot judge: behaviour that changed (a bar that is no longer
sticky), states it did not check, issues left on purpose.

## Screenshots
How to read them: before shows the whole page width, the dashed line is the
viewport edge, numbers are the issues of the "Before" report.

### 520px
Before:
<img src="<base>/before-520.png?raw=true" width="880">
After:
<img src="<base>/after-520.png?raw=true" width="<880 × viewport / before imageWidth>">

## Linter report
How many rounds it took and what each left.
Before: the text of before.txt in a code block.
After: the text of after.txt in a code block.
```

Give the after image the width `880 × viewport ÷ imageWidth of the before image`, so both are at one scale and the before image visibly runs past the after one.

## 8. Report back

Tell the user: the pull request URL, how many rounds it took and whether there was a cycle, what each fix changes for a person using the page, anything left unfixed, and which branches were pushed (the screenshots branch is easy to forget).

Two things worth saying when they apply:

- The linter can report different issues on macOS and on a Linux CI runner for the same page, because fonts differ. A clean local run does not promise a clean CI run.
- Whether the images render in the pull request can only be confirmed by opening it.
