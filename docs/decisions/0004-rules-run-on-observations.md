# 0004: Rules run on observations, not in the page

Date: 2026-11-25. Status: accepted.

## Context

A rule could run as injected JavaScript with access to the live DOM, or as a function in Node over data extracted from the page.

## Decision

Collectors extract serializable data from the page. Rules are functions in Node over that data and never touch the page. This applies to all data, including unusual kinds such as hit-test results or pixels: if a rule needs it, a collector provides it.

## Why

- **Comparative rules are natural.** A rule such as "fits at 1440px, protrudes at 400px" needs several states at once. Code running inside the page sees one state.
- **Rules are testable without a browser.** A saved observation is a JSON fixture.
- **Runs are replayable.** A captured run can be re-checked after changing a heuristic, without rendering again.
- **One capture serves many rules.** The page is measured once per state, however many rules are enabled.

## Consequences

- The observation schema has to anticipate what rules need. The layout collector therefore records a generous set of properties, and new kinds of data are added as new collectors.
- Collectors report facts ("this element paints a background"), and rules make judgements ("so it is a visual container"). Some facts are pre-digested in the page to keep observations small; for example, border widths, styles and colours are reduced to "paints a border".
- A check that needs to probe the page interactively, such as "what is under this point", must be expressed as a collector that probes for every candidate up front.
