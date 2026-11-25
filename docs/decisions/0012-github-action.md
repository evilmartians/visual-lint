# 0012: The repository is a GitHub Action

Date: 2026-11-25. Status: accepted.

## Context

We want to try the linter on another project: on each commit to its main branch, check some pages, let a coding agent fix what is found, and open a pull request. The package is not published and has no build step ([0002](0002-stack.md), [0010](0010-prototype-scope.md)).

## Decision

- The repository root has an `action.yml`: a composite action that installs the linter and Chromium, runs the CLI on the URLs it is given, and sets outputs.
- The project under test starts its own server and passes URLs. The action knows nothing about how the project is built or served.
- The action writes the `agent` and `json` reports to files in the runner's temp directory and exposes their paths and the issue count as outputs.
- The action puts a `visual-lint` command on `PATH` for later steps.
- The action does not fix anything and does not open pull requests. That stays in the calling workflow; the README has an example.
- The CLI gained `--output <format>=<file>`, repeatable, so one run writes several reports.

## Why

- **A composite action shares the runner with the job**, so the linter reaches a server on `localhost` with no tunnelling or service containers.
- **Starting a server differs in every project.** A URL list is the smallest contract between the two sides.
- **The agent needs a command, not a step.** It re-runs the linter many times while it works, which a `uses:` step cannot do.
- **Actions are not checked out under `node_modules`**, so Node runs the TypeScript sources directly and no build step is needed.
- **The job's Node version is left alone.** `actions/setup-node` would put Node 24 first on `PATH` for the project's later steps. The action uses the job's Node when it is 24 or later, and otherwise downloads its own copy, which the command calls by absolute path.
- **Reports stay out of the workspace** so they cannot end up in the fix commit.

## Consequences and limits

- Linux and macOS runners only.
- A private copy of this repository can be used only by repositories of the same owner, after access is allowed in its settings.
- The downloaded Node is checked against a checksum from the same server. This detects a broken download, not a compromised one.
- Comparing the reports before and after a fix is left to the reader. Issues have no identity that is stable across runs.
- The action's scripts are tested by hand, not in CI.
