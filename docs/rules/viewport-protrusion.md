# viewport-protrusion

The page scrolls sideways because something is wider than the viewport.

## Detection

For every state:

1. **Check that the page scrolls horizontally.** The document's scroll width exceeds its client width by more than 1px. If `html` or `body` hides horizontal overflow, nothing is reported: the content is cut off, not scrollable.
2. **Find the elements that cause it.** An element is a culprit if it is visible, not fixed positioned, has no ancestor that clips or scrolls horizontal overflow, and its right edge is past the viewport's right edge.
3. **Report the outermost culprits only.** A culprit with a culprit anywhere among its ancestors is dropped, so a wide table is reported once, not once per cell.
4. **If no culprit is found**, a page-level finding with no subject is reported.

## Confidence

| Situation | Confidence |
|---|---|
| The page does not scroll sideways in the baseline state and does in another state | high |
| The page scrolls sideways in the baseline state too | medium |

## Not flagged on purpose

- Wide content inside a container with `overflow-x: auto`.
- Off-screen helpers positioned to the left, such as visually hidden text at `left: -9999px`. They do not create scrollable overflow.

## Known gaps

- **Overflow hidden on the root.** A page that sets `overflow-x: hidden` on `body` to mask the problem is not reported, though content is probably cut off. A clipped-content rule should cover it.
- **Overflow to the left** in right-to-left pages is not handled.
- **Overlap with element-protrusion.** One defect can produce both issues, when an element leaves its container and the viewport. Grouping then makes this rule's issue a consequence of the other ([decision 0011](../decisions/0011-grouping.md)).
