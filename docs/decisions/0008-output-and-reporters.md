# 0008: Agent-first output with pluggable reporters

Date: 2026-11-25. Status: accepted.

## Context

The first consumer is an AI coding agent checking UI it has just produced. People should be served later, with richer output such as a screenshot of each problem.

## Decision

- The run produces a structured result: targets, states, issue groups and the ungrouped issues. Reporters render the groups ([0011](0011-grouping.md)).
- The first reporters are `agent` (compact text: selector, problem, where it occurs, a hint at the likely cause) and `json` (the full structured result without raw observations).
- A reporter may declare collectors, exactly as a rule does. The runner adds them to the capture.

```ts
interface Reporter {
  id: string;
  collectors?: Collector[];
  report(result: RunResult, output: ReportOutput): Promise<void>;
}
```

## Why

- An agent needs to locate the element and understand the fault in few tokens. It does not need images or styling.
- Letting reporters request data is what makes evidence extensible without touching rules. A screenshot of a problem works like this: an HTML reporter declares a screenshot collector, the runner captures a full-page image per state, and the reporter crops the rectangle that every finding already carries.

## Consequences

- Rules stay unaware of output. They supply facts, a one-line message and a static hint.
- Evidence that costs capture time is paid only when a reporter that needs it is selected.
- `ReportOutput` currently only writes text. A reporter that produces files will extend it with an output directory.
- The agent format is not a stable contract yet. It will change as we see how agents use it.
