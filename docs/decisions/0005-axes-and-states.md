# 0005: Page variation is modelled as axes and states

Date: 2026-11-25. Status: accepted.

## Context

The first rules are about viewport width, and the first design made the width sweep the central concept. The aim, though, is general visual testing: unintended scrollbars, squeezed icons, and defects unrelated to size.

## Decision

- An **axis** is one dimension of variation. Viewport width is the first. Height, text scale, colour scheme, text direction, long-content stress and interaction are candidates.
- A **state** assigns a value to every axis. The **baseline state** has every axis at its baseline value.
- The runner plans the baseline state plus one state per non-baseline value of each axis, holding the other axes at baseline. It does not build a cross product.
- The target is opened once in the baseline state, and the same page instance is moved through the other states.
- The set of axes in a run is the union of the axes the enabled rules declare.

## Why

- Width stops being special. A rule about dark mode or 200% text needs a new axis, not a new pipeline.
- Varying one axis at a time keeps the number of captures linear in the number of axis values.
- Reusing one page instance keeps element identity stable across states and is fast.

## Consequences

- Defects that appear only under a combination, such as narrow width together with large text, are not found. The exception is an axis passed as a combined axis: every state is repeated for its other values ([decision 0014](0014-long-text.md)).
- Pages that fix their structure at load time by reading the window size are seen only in their baseline structure. See "How a target is captured" in [architecture.md](../architecture.md).
- Each axis is responsible for summarizing where an issue occurs along it. The width axis produces ranges such as "320–480px".
- Axis values can be overridden per run by passing an axis with the same ID.
