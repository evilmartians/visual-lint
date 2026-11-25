# 0002: Stack

Date: 2026-11-25. Status: accepted.

## Decision

- **Language**: TypeScript, strict mode.
- **Runtime**: Node 24 or later.
- **Browser automation**: Playwright, Chromium only for now.
- **Package manager**: pnpm.
- **Tests**: Vitest.
- **No build step**: Node runs the `.ts` sources directly through its built-in type stripping. `tsc` is used for type checking only.

## Why

- Playwright gives real layout, fonts and flex/grid behaviour, and is best supported on Node.
- Running sources directly keeps the prototype loop short. It also avoids bundler transforms of the functions that are sent into the page: some transpilers inject helper calls into nested functions, which then fail inside `page.evaluate`.

## Consequences

- Only erasable TypeScript syntax is allowed: no enums, no parameter properties, no namespaces. `erasableSyntaxOnly` enforces this.
- Relative imports carry the `.ts` extension.
- Publishing to npm will need a compile step. That is deferred until the tool is proven useful.
- Functions passed to `page.evaluate` must be self-contained: they cannot reference anything from the module around them.
