# Architecture

## Pipeline

```
source → targets → [for each target] plan states → capture observations → rules → findings → aggregate → issues → group → issue groups → reporters
```

1. A **source** yields **targets**. A target knows how to bring a browser page to a ready state.
2. The runner takes the enabled rules and derives what to capture: the **axes** to vary and the **collectors** to run.
3. The runner plans the **states**: one baseline state, plus one state for each non-baseline value of each axis.
4. For each state, the runner applies the axis values to the page, waits for layout to settle, and runs every collector. The result is one **observation** per state.
5. Each **rule** receives all observations for the target and returns **findings**.
6. Findings for the same rule and element are merged into one **issue**, which records the states where it occurs.
7. Issues below the confidence threshold are dropped.
8. Issues that share a root cause are merged into **issue groups**. See [decision 0011](decisions/0011-grouping.md).
9. A **reporter** renders the groups.

Terms are defined in [glossary.md](glossary.md).

## Extension points

| Concept | Interface | Lives in | Built so far |
|---|---|---|---|
| Source | `targets()` returns a list of targets | `src/sources/` | `urls` |
| Axis | `baseline`, `values`, `apply(page, value)`, `summarize()` | `src/axes/` | `viewport-width`, `text-length` |
| Collector | `collect(page)` returns serializable data | `src/collectors/` | `layout` |
| Rule | `collectors`, `axes`, `check(context)` returns findings | `src/rules/` | `element-protrusion`, `text-overflow`, `viewport-protrusion` |
| Reporter | `collectors` (optional), `report(result, output)` | `src/reporters/` | `agent`, `json` |

Dependencies are expressed by import, not by a string registry. A rule imports the collector and axis objects it needs and lists them; the runner collects the union. This keeps the data a rule reads fully typed.

## Module layout

```
src/
  core/         types, the runner, state planning, aggregation, grouping
  sources/      where UI comes from
  axes/         ways to vary the page
  collectors/   in-page data extraction
  rules/        one file per rule, plus the list of built-in rules
  reporters/    output formats
  cli.ts        thin wrapper over the library API
  index.ts      public API
action.yml      GitHub Action that runs the CLI in another project's workflow
action/         the action's install and lint scripts
fixtures/       HTML pages with known bugs and known intentional overflows
test/           fixture-based integration tests and unit tests
site/           the website: an example page per rule, and the script that builds it
docs/           this knowledge base
```

The action only calls the CLI. See [decision 0012](decisions/0012-github-action.md).

`core` depends on nothing else in `src`. Everything else depends on `core/types.ts`. Rules depend on collectors and axes. Nothing depends on the CLI.

## Boundaries that must hold

- **Only collectors touch the page for reading.** Rules, aggregation and grouping work on plain data. See [decision 0004](decisions/0004-rules-run-on-observations.md).
- **Only axes and targets change the page.** A collector must not alter layout.
- **Observations are serializable.** A captured run can be saved and replayed against changed rules.
- **Rules do not decide what belongs together.** A rule reports each violating element. Grouping is a separate stage and needs only what element references carry: ancestor IDs and a structural pattern.
- **Rules know nothing about output.** They return structured findings; wording for a particular audience belongs to reporters, apart from the one-line `message` and the rule's static `hint`.

## How a target is captured

The target is opened once, in the baseline state. Opening includes waiting until the page is ready; for a URL that is the load event, an idle network and optionally a selector ([decision 0013](decisions/0013-waiting-for-a-page.md)). The runner then moves the same page instance through the other states. It does not reload between states.

This keeps element identity stable: the layout collector gives every element a numeric ID held in an in-page `WeakMap`, so a rule can follow one element across states. The DOM is not modified.

The cost is that a page which decides its structure once at load time, by reading the window width in JavaScript, is observed in its baseline structure only. If this proves to matter, an axis can be given a "reload after apply" flag; element identity would then fall back to selectors.

## State planning

States are not a cross product of all axes. The plan is the baseline state plus one state per non-baseline value of each axis, with the other axes held at baseline. With one axis of 29 widths this is 29 states. With five axes of that size it is still about 140 states, not millions.

A run can also have combined axes, such as `text-length`: every state is repeated for each of their other values. See decisions [0005](decisions/0005-axes-and-states.md) and [0014](decisions/0014-long-text.md).

## Open questions

- **Interaction states.** Hover, focus, open menus and modals fit the axis model in principle, but an interaction axis needs per-target knowledge of what to click. Not designed yet.
- **Reload-dependent pages.** See above.
- **Saving and replaying observations.** The data model allows it; no command exists yet.
- **Suppression.** Inline suppression (`data-vl-ignore="rule-id"`) and a configuration file are planned, not built.
- **A second-stage judge.** Rules are async so a vision model could confirm or reject findings. Nothing is designed.
