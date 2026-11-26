# 0009: A generic source of UI

Date: 2026-11-25. Status: accepted.

## Context

The prototype checks a list of URLs. Later inputs may be component stories, a directory of static files, or screens that need a login or some clicks to reach.

## Decision

```ts
interface Source {
  id: string;
  targets(): Promise<Target[]>;
}

interface Target {
  id: string;
  open(page: Page, context: OpenContext): Promise<void>;
}
```

- A source enumerates targets.
- A target is anything that can bring a browser page to a ready state. The runner knows nothing about URLs.
- The first source is `urls([...])`. Its targets navigate to the URL and wait for the load event, and since [0013](0013-waiting-for-a-page.md) for the network to go idle.
- The CLI accepts URLs and local file paths; paths are converted to `file://` URLs.

## Why

`open(page)` is the smallest interface that covers every input we can foresee. A Storybook source lists stories and navigates to each iframe URL. A target behind a login runs its login steps inside `open`.

## Consequences

- The Playwright `Page` type is part of the target interface, so sources are tied to Playwright. This is accepted; see [0002](0002-stack.md).
- Setup hooks are not a separate concept. They are part of what a target's `open` does.
- A target ID must be unique within a run and meaningful to the reader of a report. For URL targets it is the URL.
