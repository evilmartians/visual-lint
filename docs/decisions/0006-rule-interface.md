# 0006: The rule interface

Date: 2026-11-25. Status: accepted.

## Decision

A rule is an object:

```ts
interface Rule {
  id: string;
  description: string;
  hint?: string;                 // likely causes and fixes, static per rule
  collectors: Collector[];       // data the rule reads
  axes: Axis[];                  // axes the rule wants varied; may be empty
  check(context: RuleContext): RuleFinding[] | Promise<RuleFinding[]>;
}

interface RuleContext {
  target: { id: string };
  observations: Observation[];   // every state captured for this target
  baseline: Observation;
}
```

- A rule receives **all** observations for the target, not only those for the axes it declared.
- Collectors and axes are referenced as imported objects, not as string IDs.
- `check` may be async.

## Why

- **One interface serves both kinds of rule.** An invariant rule loops over the observations and checks each. A comparative rule also reads the baseline. Neither needs a separate base type.
- **Invariant rules get coverage for free.** A squeezed-icon rule declares no axes, yet it is checked at every width another rule asked for.
- **Imports give types.** `read(observation, layout)` returns the layout collector's data type without casts or a registry.
- **Async leaves room** for rules that read pixels or call a model.

## Consequences

- A rule must tolerate observations that vary along axes it did not ask for.
- Adding a rule that needs no new data is one file plus a line in `src/rules/index.ts`.
- Adding a rule that needs new data is a rule plus a collector.
- Per-rule options, such as tolerances, are constants inside the rule for now. A configuration mechanism is not designed yet.
