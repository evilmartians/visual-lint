# 0001: A baseline-free linter with universal rules

Date: 2026-11-25. Status: accepted.

## Context

There are three ways to find visual defects automatically: compare screenshots against approved baselines, ask a vision model to judge screenshots, or check the computed layout against rules. The project's aim is general visual testing with a growing set of rules, starting with responsive defects such as a button pushed out of its container at a narrow width.

## Decision

visual-lint is a linter for rendered pages.

- Rules encode what "broken" looks like in general. No baselines, no reference screenshots, no approval step.
- Built-in rules are universal. Project-specific checks, such as "spacing must use the design tokens", are out of scope.
- The tool has the usual linter machinery: rule IDs, per-rule enablement, and (later) configuration and inline suppression.

## Why

- Screenshot comparison detects change, not defects. It passes a bug that was present when the baseline was approved, and it needs baseline maintenance.
- A vision model as the primary detector is slow, costly and not deterministic.
- Most layout defects are geometric facts that can be read from the page: a rectangle outside another rectangle, content wider than the viewport.

## Consequences

- A rule must be able to justify a finding from the page alone. Where that is uncertain, it lowers the finding's confidence ([0007](0007-findings-and-confidence.md)).
- Defects that are only a matter of taste or brand are not detectable.
- A vision model may still be added as a second stage that judges findings. The rule interface is async to leave room for it.
- Custom rules can use the same interface as built-in ones, but nothing is built to load them yet.
