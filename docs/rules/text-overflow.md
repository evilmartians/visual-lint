# text-overflow

Text spills out of the box it is drawn in.

The motivating case: a "Comment on file" button with a fixed height, in a file header laid out as a flex row. At a narrow width the label wraps onto a second line, and that line is drawn below the button's border. The button itself stays inside the header, so [element-protrusion](element-protrusion.md) has nothing to report.

## Detection

For every element that has text of its own, in every state:

1. **Measure the text.** The layout collector records the rectangle around the lines of the element's own text, without its descendants' text.
2. **Find the visual container.** The same search as in element-protrusion, but it starts at the element itself: a button with a border is the container of its own label. Text in a clipping or scrolling box is not checked.
3. **Compare rectangles.** Horizontally, the text overflows if it extends more than 1px past the container's border box. Vertically, it must extend by more than a quarter of a line, because a line's box includes space above and below the glyphs.
4. **Leave protruding elements to element-protrusion.** An edge that the element's own box also crosses is skipped. The exception is an inline element crossing the top or bottom edge, which element-protrusion does not check.

The finding is about the element that holds the text, so a label wrapped in a `<span>` is reported on the span, with the button as the container.

## Confidence

| Situation | Confidence |
|---|---|
| The text is present and fits in the baseline state, and overflows in another state | high |
| The text overflows in the baseline state too | medium |
| The text is not present in the baseline state | medium |

## Not flagged on purpose

- Labels truncated with `overflow: hidden`.
- Boxes that grow with their text.
- Counters and badges whose line is slightly taller than their box.

These cases are in `fixtures/intentional-overflow.html`.

## Known gaps

- **Overflow into the padding** is not reported. The text is compared with the border box, so a label touching its border passes.
- **Overflow of a box without a visible edge** is not reported unless the text also leaves the painted box around it. Text may then overlap its neighbours, which a collision rule should cover.
- **Wrapping that fits** is not reported: a row that only gets taller needs an unwanted-wrapping rule.
- **Form control values** and generated content (`::before`, `::after`) are not text nodes and are not measured.
