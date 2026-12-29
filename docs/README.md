# visual-lint knowledge base

visual-lint is a linter for rendered web pages. It opens a page in a real browser, puts it into a number of states (for example, different viewport widths), and reports things that look broken: elements pushed out of their containers, pages that scroll sideways, and so on.

## Where to look

| File | Contents |
|---|---|
| [architecture.md](architecture.md) | The pipeline, the extension points, and how a run works |
| [glossary.md](glossary.md) | The project's terms: axis, state, collector, observation, finding, issue |
| [decisions/](decisions/) | One file per decision, with the reason it was made |
| [rules/](rules/) | One file per rule: what it detects, its heuristics, its known gaps |
| [rules/README.md](rules/README.md) | Rule catalogue, including candidate rules not yet built |

## Decisions

| # | Decision |
|---|---|
| [0001](decisions/0001-linter-not-regression-testing.md) | A baseline-free linter with universal rules, not visual regression testing |
| [0002](decisions/0002-stack.md) | TypeScript on Node, Playwright, pnpm, Vitest, no build step |
| [0003](decisions/0003-single-package.md) | One package with module folders, not a monorepo |
| [0004](decisions/0004-rules-run-on-observations.md) | Rules are pure functions over collected data and never touch the page |
| [0005](decisions/0005-axes-and-states.md) | Page variation is modelled as axes and states; width is only the first axis |
| [0006](decisions/0006-rule-interface.md) | Rules declare their collectors and axes; invariant and comparative rules share one interface |
| [0007](decisions/0007-findings-and-confidence.md) | Findings carry a confidence level; the default threshold is strict |
| [0008](decisions/0008-output-and-reporters.md) | Output is agent-first; reporters are pluggable and can request their own data |
| [0009](decisions/0009-sources-and-targets.md) | A generic source of UI; a URL list is the first source |
| [0010](decisions/0010-prototype-scope.md) | What the prototype includes and leaves out |
| [0011](decisions/0011-grouping.md) | Issues are grouped by root cause before reporting |
| [0012](decisions/0012-github-action.md) | The repository is a GitHub Action that lints pages served by the calling job |
| [0013](decisions/0013-waiting-for-a-page.md) | A URL target waits for the network to go idle, and optionally for a selector |
| [0014](decisions/0014-long-text.md) | Long file paths and URLs are tested by changing the text in the page |
| [0015](decisions/0015-website.md) | The website is generated from real linter runs and deployed to GitHub Pages |

## Conventions

- A new decision gets the next number and a short file with Context, Decision, Why and Consequences.
- A decision that is reversed is not deleted: mark it "Superseded by NNNN" at the top.
- Every rule has a file in `rules/`. A false positive found in the wild is added to that file and to the fixtures.
