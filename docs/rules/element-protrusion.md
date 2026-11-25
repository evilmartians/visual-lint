# element-protrusion

An in-flow element extends past the edge of its visual container.

The motivating case: a file header laid out as a flex row. At a narrow width its items cannot shrink any further, and the last one, a "Viewed" checkbox label, is pushed out through the header's right border.

## Detection

For every visible element in every state:

1. **Skip elements that are placed deliberately.** Absolutely and fixed positioned elements, and elements with a transform, are not checked.
2. **Find the visual container.** Walk up the ancestors and stop at the first one that paints a border, a background or a shadow. A container that has collapsed to zero width still counts. The search gives up, and the element is not checked, when it reaches:
   - an ancestor that clips or scrolls its overflow (the content is then cut off, not protruding; that is a different rule);
   - an absolutely or fixed positioned ancestor without a visible edge;
   - `body` or `html` (covered by [viewport-protrusion](viewport-protrusion.md)).
3. **Compare rectangles.** The element protrudes if its box extends more than 1px past the container's border box on any side. Inline elements are checked horizontally only, because inline boxes routinely exceed their line vertically.
4. **Report the outermost element only.** If a protruding element's ancestor, below the same container, also protrudes, only the ancestor is reported.

The container is recorded on each finding, so all elements pushed out of one container are reported as one group ([decision 0011](../decisions/0011-grouping.md)).

## Confidence

| Situation | Confidence |
|---|---|
| The element is visible and inside its container in the baseline state, and protrudes in another state | high |
| The element protrudes in the baseline state too | medium |
| The element is not visible in the baseline state | medium |

## Not flagged on purpose

- Badges and close buttons positioned on a corner with `position: absolute`.
- Content inside scroll containers.
- Full-bleed elements made with negative margins, which protrude in every state and so stay at medium.
- Inline code or links with vertical padding.

These cases are in `fixtures/intentional-overflow.html`.

## Known gaps

- **Text overflowing directly.** A long word wider than its box has no element of its own to measure. The layout collector already records scroll sizes, so a text-overflow rule can cover this.
- **A defect present at the baseline width** is reported at medium and hidden by default.
- **Protrusion in two steps.** If an element overflows an unpainted wrapper, and the wrapper sits inside a painted card, the element is compared with the card. This is the intended behaviour, but it means the reported container may be several levels up.
- **Transforms** are skipped entirely, including elements that are merely animated into place.
