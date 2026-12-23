# 0013: A URL target waits for the network to go idle

Date: 2026-11-26. Status: accepted.

## Context

A URL target waited only for the load event. A single-page app renders after that: it requests its data and builds the page when the response arrives. The runner started the sweep at once, so the first widths were measured on a half-empty page. How many depended on the speed of the run, and the same page gave different reports from run to run.

## Decision

- After the load event, a URL target waits until the network is idle: no request for 500ms (Playwright's `networkidle`).
- If the network is still busy when the wait times out, the page is measured anyway and the target's result gets a **warning**. Reporters show it.
- `urls(list, { waitFor })` also waits until a CSS selector matches an element, attached to the DOM and not necessarily visible. If it never matches, the run fails.
- The network wait can be turned off (`networkIdle: false`), for a page that keeps a request open and is given a selector instead. Without a selector this is the old behaviour: only the load event.
- One timeout, 15 seconds by default, limits each of the two waits.
- The CLI has `--wait-for`, `--no-wait-idle` and `--wait-timeout`; the action has the inputs `wait-for`, `wait-idle` and `wait-timeout`.
- Measuring is limited too. Fonts get 5 seconds in total per target, then the page is measured with a warning. If a page does not respond within 30 seconds in one state, for example because a script never yields, the run fails.
- `Target.open` receives a second argument with `warn(message)`. The runner stores the messages in `TargetResult.warnings`.

## Why

- **Network idle needs no configuration** and covers the usual case: content rendered from a request made at load, including code loaded in chunks.
- **A page with long polling never goes idle**, and is often complete. Failing would make the linter unusable there. Measuring silently would hide that the result may be wrong, so it is measured with a warning.
- **A selector is the caller's own definition of ready.** It covers what the network cannot show, such as content rendered after a timer. If it never matches, the page is not the one the caller meant to check, so there is nothing valid to report.
- **Attached, not visible**, so that an element hidden at the baseline width does not time out.
- **Warnings travel in the result**, not on stderr, so they reach the report files the action gives to a coding agent.

## Consequences and limits

- Every target takes at least half a second longer.
- One selector applies to every URL in a run. A selector per URL needs a configuration file, which does not exist yet.
- The wait happens once, when the page is opened. Content that a page loads in response to a change of width is covered only by the per-state wait for fonts and two frames.
- A page that renders late with no request in flight, and is run without `--wait-for`, is still measured too early, with no warning.
- Long polling keeps the network busy; a WebSocket and server-sent events do not.
- The limits apply per target, so a run over many long-polling pages takes 15 seconds longer for each.
