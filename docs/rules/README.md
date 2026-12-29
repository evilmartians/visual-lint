# Rule catalogue

## Built

| Rule | Kind | Axes | Collectors | Detects |
|---|---|---|---|---|
| [element-protrusion](element-protrusion.md) | Comparative | viewport-width | layout | An in-flow element extending past the edge of its visual container |
| [text-overflow](text-overflow.md) | Comparative | viewport-width | layout | Text spilling out of the box it is drawn in, such as a wrapped label in a fixed-height button |
| [viewport-protrusion](viewport-protrusion.md) | Comparative | viewport-width | layout | The page scrolling sideways, and the element that causes it |

## Candidates

These are ideas, not commitments. Each names the data it would need.

| Rule | Kind | Needs | Check |
|---|---|---|---|
| Clipped content | Invariant | layout | Content cut off by `overflow: hidden` with no ellipsis and no way to scroll |
| Unintended scrollbar | Invariant | layout | A scrollable element whose content overflows by only a few pixels, or scrolls on an axis where nothing useful is hidden |
| Collision | Comparative | layout | Sibling elements that overlap in one state and not in the baseline |
| Unwanted wrapping | Comparative | layout, text lines | One item of a row dropping to its own line; a button label breaking into several lines |
| Squeezed icon | Invariant | media collector (intrinsic sizes, SVG viewBox) | Rendered aspect ratio differs from the intrinsic ratio |
| Occluded control | Invariant | hit-test collector | The element at a control's centre is not the control or its descendant |
| Broken image | Invariant | media collector | An image that failed to load or renders at zero size |
| Low contrast | Invariant | styles or pixels | Text contrast below a threshold against what is actually behind it |
| Small tap target | Invariant | layout | An interactive element smaller than a minimum size at touch widths |

## Writing a rule

1. Add `src/rules/<id>.ts` exporting a `Rule`. List the collectors and axes it needs.
2. Register it in `src/rules/index.ts`.
3. Add a fixture that must trigger it, and add cases that must not trigger it to `fixtures/intentional-overflow.html` or a new negative fixture.
4. Add `docs/rules/<id>.md`: what it detects, the heuristics, how confidence is assigned, and known gaps.
5. Add `site/examples/<id>.html` and its fix in `site/examples.ts`. The website build fails without them.
