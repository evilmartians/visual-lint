# 0010: Prototype scope

Date: 2026-11-25. Status: accepted.

## Goal

Prove that geometric rules over a width sweep find real responsive defects with few false positives, using the general interfaces from the start so that a useful prototype can be built on.

## Included

| Part | Content |
|---|---|
| Source | `urls` |
| Axis | `viewport-width`: 320 to 1440px in steps of 40, baseline 1440 |
| Collector | `layout` |
| Rules | `element-protrusion`, `viewport-protrusion` |
| Reporters | `agent`, `json` |
| CLI | `visual-lint <url or file>...` with format, confidence and width options |
| Fixtures | A reproduction of the "Viewed" button pushed out of a file header, a page that scrolls sideways, and a page of intentional overflows that must produce no issues |

## Left out, with the place reserved

- More rules: collision, clipped content, unwanted wrapping, unintended scrollbars, squeezed icons, occluded controls. See [rules/README.md](../rules/README.md).
- More axes: height, text scale, colour scheme, direction, content stress, interaction.
- Screenshots and an HTML report.
- Configuration file and inline suppression.
- Saving and replaying observations.
- Sources other than URLs.
- A compile step and npm publishing.

## How we will judge it

Run it on real pages. The prototype is useful if the default output on a typical page is short, and most of what it reports is something a person would agree is broken.
