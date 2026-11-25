# visual-lint

A linter for rendered web pages. It opens a page in a real browser, moves it through a set of states (currently viewport widths), and reports things that look broken.

This is a prototype. The design, the decisions behind it and the rule documentation are in [docs/](docs/README.md).

## Setup

```sh
pnpm install
pnpm exec playwright install chromium
```

Requires Node 24 or later. There is no build step.

## Usage

```sh
node src/cli.ts fixtures/protrusion-flex-row.html
node src/cli.ts https://example.com --widths 320:1440:80
node src/cli.ts page.html --format json --min-confidence medium
node src/cli.ts page.html --no-group    # every issue separately
node src/cli.ts --help
```

The exit code is 0 when nothing is reported, 1 when there are issues, and 2 on an error.

## Development

```sh
pnpm test        # fixture-based integration tests and unit tests
pnpm typecheck
```

To add a rule, see "Writing a rule" in [docs/rules/README.md](docs/rules/README.md).
