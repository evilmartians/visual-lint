# 0015: The website is generated from real linter runs

Date: 2026-12-29. Status: accepted.

## Context

We want a public page that shows what each rule catches, with a screenshot before and after the fix.

## Decision

- `site/build.ts` writes one static page to `site/dist`, which is not committed. A GitHub Actions workflow deploys it to GitHub Pages on every push to `main`, and builds it without deploying on pull requests.
- Every rule has one example page in `site/examples/`, and its fix in `site/examples.ts` is a text replacement in that page.
- The build lints both versions. It fails if a rule has no example, if the broken version is not reported exactly once by that rule, or if the fixed version is reported.
- "Before" is the broken layout and "after" is the fixed one, at the same viewport width.
- The website itself must pass the linter.

## Why

- Screenshots, messages and widths cannot drift from what the rules do.
- One page needs no site framework, and Node runs the TypeScript directly ([0002](0002-stack.md)).

## Consequences

- A new rule needs an example before the website builds.
- The examples use a bundled font, so that text has the same width on every OS.
- The examples are separate from `fixtures/`: fixtures cover edge cases, examples have to be easy to read.
