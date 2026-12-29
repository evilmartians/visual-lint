# visual-lint

A linter for rendered web pages. It opens a page in a real browser, moves it through a set of states (currently viewport widths), and reports things that look broken.

This is a prototype. The design, the decisions behind it and the rule documentation are in [docs/](docs/README.md).

## Setup

```sh
pnpm install
pnpm exec playwright install chromium
```

Requires Node 24 or later. There is no build step.

## Usage

```sh
node src/cli.ts fixtures/protrusion-flex-row.html
node src/cli.ts https://example.com --widths 320:1440:80
node src/cli.ts page.html --format json --min-confidence medium
node src/cli.ts http://localhost:3000/ --wait-for '.toolbar'   # a page that renders after loading data
node src/cli.ts page.html --no-group    # every issue separately
node src/cli.ts page.html --output json=out/report.json   # also write a report to a file
node src/cli.ts --help
```

The exit code is 0 when nothing is reported, 1 when there are issues, and 2 on an error.

### When a page is measured

The linter opens a page, waits for the load event and then until the network has been idle for half a second. This covers pages that render after requesting their data.

- `--wait-for <selector>` also waits until the CSS selector matches an element. Use it when content appears with no request in flight, or to be sure a particular part has rendered. The selector applies to every URL of the run. If it never matches, the run fails.
- `--wait-timeout <ms>` limits each wait. The default is 3000.
- A page that keeps a request open (long polling) never goes idle. It is measured when the wait times out, and the report has a warning for that page. For such a page, pass `--no-wait-idle` to skip the network wait, together with a `--wait-for` selector so the linter still knows when the page is ready.

## Use in another project's GitHub Actions

This repository is also a GitHub Action. A project starts its own server in a workflow, gives the action the page URLs, and gets back a report. The action runs on the same runner as the job, so `localhost` URLs work.

The action:

- installs the linter and Chromium, and caches the browser;
- checks the pages and writes a text report and a JSON result to files outside the workspace;
- shows the text report in the job summary;
- puts a `visual-lint` command on `PATH` for later steps, so a script or a coding agent can re-run the linter.

It does not change the job's Node version. If the job's Node is older than 24, the action downloads its own copy and uses it only for the linter.

### Requirements

- A Linux or macOS runner.
- This repository on GitHub. Reference the action as `evilmartians/visual-lint@<commit SHA>`.
- If this repository is private, the calling repository must have the same owner, and access must be allowed here under Settings → Actions → General → Access.

### Check pages

```yaml
steps:
  - uses: actions/checkout@v4
  - run: npm ci
  - run: npm run dev &
  - run: npx wait-on http://localhost:3000

  - uses: evilmartians/visual-lint@<commit SHA>
    with:
      urls: |
        http://localhost:3000/
        http://localhost:3000/pricing
      fail-on-issues: true
```

Replace the three `run` steps with whatever installs and starts your project. Start the server in the background and wait until it responds before the action runs.

### Inputs

| Input | Default | Meaning |
|---|---|---|
| `urls` | none | Pages to check, one URL per line. Lines starting with `#` are ignored. With no URLs the action only installs the `visual-lint` command. |
| `widths` | `320:1440:40` | Viewport widths, as `min:max:step` or a comma list. |
| `wait-for` | none | A CSS selector that must match on every page before it is measured. See [When a page is measured](#when-a-page-is-measured). |
| `wait-idle` | `true` | Wait for the network to go idle. Set to `false` for pages that keep a request open, and give `wait-for`. |
| `wait-timeout` | `3000` | Limit for each wait on a page, in milliseconds. |
| `long-text` | `false` | Also test every width with file paths, file names and URLs replaced by long ones. Experimental; doubles the states. See [decision 0014](docs/decisions/0014-long-text.md). |
| `min-confidence` | `high` | Report issues at or above `high`, `medium` or `low`. |
| `fail-on-issues` | `false` | Fail the step when issues are reported. A linter error always fails the step. |

### Outputs

| Output | Meaning |
|---|---|
| `issues` | Number of issues reported, after grouping by root cause. |
| `report` | Path of the text report, written for a coding agent. |
| `json` | Path of the full result as JSON. |

The outputs are empty when no URLs were given.

### Fix issues with Claude and open a pull request

This workflow runs on every commit to `main`. When the linter reports issues, Claude Code fixes them, the linter runs again, and the result goes into one pull request on the branch `visual-lint/fixes`. The branch is rebuilt from `main` on every run.

```yaml
name: visual-lint

on:
  push:
    branches: [main]

concurrency:
  group: visual-lint
  cancel-in-progress: true

permissions:
  contents: write
  pull-requests: write

env:
  PAGES: |
    http://localhost:3000/
    http://localhost:3000/pricing

jobs:
  fix:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4

      # Replace with whatever installs and starts your project.
      - run: npm ci
      - run: npm run dev &
      - run: npx wait-on http://localhost:3000

      - id: lint
        uses: evilmartians/visual-lint@<commit SHA>
        with:
          urls: ${{ env.PAGES }}

      - name: Fix with Claude
        if: steps.lint.outputs.issues != '0'
        env:
          ANTHROPIC_API_KEY: ${{ secrets.ANTHROPIC_API_KEY }}
        run: |
          npm install -g @anthropic-ai/claude-code
          claude -p "The text on stdin is a visual-lint report of layout defects in pages
          served by this project's dev server, which is running. Fix the causes in the
          source code. Do not hide a defect with overflow: hidden or by removing content.
          After each change, run \`visual-lint <url>\` on the affected page to check it.
          Stop when the report is clean or the remaining issues are intentional." \
            --allowedTools "Read" "Edit" "Glob" "Grep" "Bash(visual-lint *)" \
            < "${{ steps.lint.outputs.report }}"

      - id: verify
        if: steps.lint.outputs.issues != '0'
        uses: evilmartians/visual-lint@<commit SHA>
        with:
          urls: ${{ env.PAGES }}

      - name: Open or update the pull request
        if: steps.lint.outputs.issues != '0'
        env:
          GH_TOKEN: ${{ github.token }}
          BEFORE: ${{ steps.lint.outputs.report }}
          AFTER: ${{ steps.verify.outputs.report }}
          BRANCH: visual-lint/fixes
        run: |
          if [ -z "$(git status --porcelain)" ]; then
            echo "Claude changed nothing."
            exit 0
          fi

          git config user.name "github-actions[bot]"
          git config user.email "41898282+github-actions[bot]@users.noreply.github.com"
          git switch -C "$BRANCH"
          git add -A
          git commit -m "Fix layout issues found by visual-lint"
          git push --force origin "$BRANCH"

          body="$RUNNER_TEMP/pr-body.md"
          {
            echo "Fixes for layout issues that visual-lint found at $GITHUB_SHA."
            echo
            echo "Before:"
            echo
            echo '```'
            cat "$BEFORE"
            echo '```'
            echo
            echo "After:"
            echo
            echo '```'
            cat "$AFTER"
            echo '```'
          } > "$body"

          if [ -n "$(gh pr list --head "$BRANCH" --state open --json number --jq '.[].number')" ]; then
            gh pr edit "$BRANCH" --body-file "$body"
          else
            gh pr create --head "$BRANCH" --base main \
              --title "Fix layout issues found by visual-lint" --body-file "$body"
          fi
```

Before the first run:

- Add an `ANTHROPIC_API_KEY` secret to the repository.
- Allow workflows to open pull requests: Settings → Actions → General → "Allow GitHub Actions to create and approve pull requests".
- Use a dev server that picks up file changes without a restart. Claude re-runs the linter against the running server, and so does the verify step.

Things to know:

- **Review every pull request.** The linter confirms that an element no longer sticks out. It cannot tell whether the fix looks right.
- **Other workflows do not run on these pull requests.** GitHub does not trigger workflows for pull requests opened with the default `GITHUB_TOKEN`. Use a personal access token or a GitHub App token for `GH_TOKEN` and for the checkout if you need your CI to run on them.
- **Intentional overflows are reported on every run.** There is no way to suppress an issue yet.
- **The "After" report can still list issues.** The pull request is opened whenever Claude changed files, so that partial fixes are visible.

## Development

```sh
pnpm test        # fixture-based integration tests and unit tests
pnpm typecheck
pnpm site        # build the website into site/dist
```

The website shows what each rule catches, before and after a fix. It is deployed to GitHub Pages on every push to `main`. See [decision 0015](docs/decisions/0015-website.md).

To add a rule, see "Writing a rule" in [docs/rules/README.md](docs/rules/README.md).
