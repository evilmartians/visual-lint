# 0007: Findings, issues and confidence

Date: 2026-11-25. Status: accepted.

## Context

Detecting overflow is easy. The hard part is that a lot of overflow is intentional: badges, tooltips, negative margins, carousels. A linter that reports those is switched off.

## Decision

- A **finding** is one violation in one state. It carries the subject element, optional related elements (such as the container), a one-line message, a rectangle in page coordinates, a magnitude, and a confidence level.
- Confidence is `high`, `medium` or `low`.
- A finding may also name a **container**, the element within which the problem occurs. Grouping uses it ([0011](0011-grouping.md)).
- Findings for the same rule and subject element are merged into one **issue**. The issue records every state where it occurs, a per-axis summary, the worst finding, and the highest confidence among its findings.
- The default threshold is `high`. Lower-confidence issues are reported only on request.

## How rules assign confidence

The main source of high confidence is the comparison with the baseline state: an element that sits inside its container at the baseline width and outside it at another width is almost certainly a defect. The same violation present in every state, including the baseline, may be intentional and is `medium`.

Each rule documents its own confidence logic in `docs/rules/`.

## Why

- Precision first. The tool is meant to gate work, by an agent or in CI, so a default run must contain very few false positives.
- A graded scale keeps the lower-confidence findings available for audits without polluting the default output.
- Merging across states turns thirty findings at thirty widths into one issue with a range, which is what a reader acts on.

## Consequences

- A defect that is present at the baseline too is hidden by default. This is a deliberate trade for precision and is the first thing to revisit if recall is too low.
- The rectangle on every finding is what later allows a reporter to crop a screenshot of the problem.
- Levels are coarse on purpose. A numeric score would suggest a calibration we do not have.
