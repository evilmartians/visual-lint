# 0003: One package with module folders

Date: 2026-11-25. Status: accepted.

## Decision

The project is a single package. Sources, axes, collectors, rules and reporters are folders under `src/`, each behind the interfaces in `src/core/types.ts`.

## Why

A monorepo costs setup and maintenance time before we know the tool is useful. The module boundaries that matter are enforced by the interfaces and the dependency directions described in [architecture.md](../architecture.md), not by package boundaries.

## Consequences

- Splitting later is mechanical as long as the dependency directions hold: `core` depends on nothing, nothing depends on the CLI.
- The trigger for splitting is a real need for third-party rules or plugins, or a consumer that wants the core without Playwright.
