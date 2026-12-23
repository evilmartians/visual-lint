# 0011: Issues are grouped by root cause before reporting

Date: 2026-11-25. Status: accepted.

## Context

The first run on a real page, a code review screen that breaks below about 1200px, produced 205 issues at high confidence. All were real protrusions, but they came from about six root causes:

- A toolbar that cannot wrap was reported once per child, six times.
- Most elements pushed out of their container also left the viewport, so both rules reported them.
- Syntax-highlighting tokens inside code lines were reported one by one: 166 issues.
- Two file cards with the same structure each produced the same set.

A report of 205 items is not usable by an agent or a person.

## Decision

A grouping stage runs after aggregation and the confidence filter, and before reporting. It turns issues into **issue groups**, which are what reporters render. It works in three steps, in this order:

1. **Consequences.** An issue becomes a consequence of another issue when
   - both are about the same element (the one that names a container is primary, then rule order decides), or its element is nested inside the other issue's element; and
   - it occurs only in states where the other issue also occurs. (Amended 2026-12-23: this first applied to nested elements only, which hid a button's text overflow at widths where the button itself did not protrude.)

   Consequences are kept on the group and summarized as a count, not listed.
2. **Container.** Issues of the same rule that name the same container form one group. The group is about the container; its issues are listed worst first.
3. **Repeated components.** Groups of the same rule whose place (the container, or the element when there is none) has the same structural pattern are merged. The worst instance is shown; the others are listed as "similar".

Groups are sorted by the number of states they affect, then by severity.

To support this:

- A finding has a first-class optional `container`: the element within which the problem occurs.
- An element reference carries its ancestor IDs and a structural `pattern`: the tag names of its ancestors, then its own tag and classes. IDs and positions are left out, so repeated components share a pattern.
- Grouping is a pure function over issues. It needs no access to observations, because the references carry what it needs.

The agent reporter also collapses the elements listed inside one group by pattern: "and 8 similar elements".

## Why

- **Rules stay simple and precise.** A rule reports each violating element with its own confidence and magnitude. Deciding what belongs together is one generic stage, not logic repeated in every rule.
- **Filtering before grouping** keeps a low-confidence element from being pulled into a high-confidence group.
- **Consequences before containers**, because an element's states must be compared with the states of the element it sits in, not with the wider range of a whole group.
- **Nothing is discarded.** The ungrouped issues remain in the result, and `--no-group` reports them.

## Result on the page that motivated this

205 issues became 7 groups: the toolbar, the top bar, the file header, the file card, the hunk toggle, the code cells, and one page-level overflow.

Fixing "outermost element" detection in viewport-protrusion, which a zero-width table cell had defeated, accounted for the first reduction, from 205 to 118.

## Consequences and limits

- **A nested defect can be hidden as a consequence.** If an element is broken on its own account, but only in states where an ancestor is already reported, it is counted and not listed. It reappears once the ancestor is fixed.
- **The pattern can merge unrelated elements** that share tags, depth and classes, and can fail to merge components whose classes differ by state, such as `.selected`.
- **Width ranges are compared exactly.** With coarse steps, a nested issue that occurs at one more width than its ancestor stays separate.
- **Inline fragments are not rolled up to a block ancestor.** They are collapsed by pattern at display time, which was enough for the motivating page.
- Grouping steps are fixed. If rules need their own grouping logic, the steps can become an extension point.
