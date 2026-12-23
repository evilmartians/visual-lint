# Glossary

**Source**: something that produces targets. The first source is a list of URLs. A Storybook index or a directory of HTML files would be other sources.

**Target**: one piece of UI to check. A target has an ID and an `open(page)` function that brings a browser page to a ready state. For a URL target that is a navigation; later it could include logging in or clicking through to a screen.

**Warning**: a reason to doubt a target's result, recorded while the target is opened. Example: the network was still busy when the wait for it timed out. Reporters show warnings next to the target.

**Axis**: a dimension along which the page's state can vary, such as viewport width, text scale or colour scheme. An axis has a baseline value, a list of values to test, and a function that applies a value to the page.

**State**: one value for every axis in the run. Example: viewport width 400px, with every other axis at its baseline.

**Baseline state**: the state with every axis at its baseline value. The page is opened in this state, and comparative rules use it as the reference.

**Collector**: a function that runs against the page in a given state and returns serializable data of one kind. The layout collector returns each element's rectangle and the styles that matter for layout.

**Observation**: everything the collectors returned for one state of one target.

**Rule**: a function that receives a target's observations and returns findings. A rule declares which collectors and axes it needs.

**Invariant rule**: a rule whose condition must hold in every single state, such as "an icon's rendered aspect ratio matches its intrinsic ratio".

**Comparative rule**: a rule that uses one state as the reference for another, such as "this element fits its container at the baseline width and protrudes at a narrower one".

**Finding**: one violation of one rule in one state, usually about one element.

**Issue**: all findings for the same rule and element in one target, merged. An issue records the states where it occurs, summarized per axis ("320–480px").

**Issue group**: issues that share a root cause, reported as one item. In output a group is simply called an issue.

**Consequence**: an issue explained by another one, because it is about the same element or an element nested inside it, in the same states. Consequences are counted on their group and not listed.

**Container** (of a finding): the element within which the problem occurs. Issues of one rule with the same container form one group.

**Pattern**: an element's structural signature: the tag names of its ancestors, then its own tag and classes. Repeated components share a pattern.

**Confidence**: how likely a finding is to be a real defect: `high`, `medium` or `low`. An issue takes the highest confidence among its findings.

**Reporter**: a function that renders a run's result for some audience.

**Subject**: the element a finding is about.

**Visual container**: the nearest ancestor of an element that has a visible edge: a border, a background or a shadow. Overflowing an invisible wrapper is not visible to anyone, so protrusion is measured against the visual container.

**Protrusion**: an element extending past the edge of its visual container (element protrusion) or past the edge of the viewport (viewport protrusion).

**In-flow element**: an element that is not absolutely or fixed positioned. Out-of-flow elements are usually placed outside their container on purpose.
