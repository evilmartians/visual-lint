# 0014: Long file paths and URLs are tested by changing the text in the page

Date: 2026-12-23. Status: prototype.

## Context

A layout can work with the data in a project's fixtures and break with real data. The motivating case: a file header whose "Comment on file" button is squeezed by a long path. The sample review of the project under test has only short paths, so the linter reported nothing.

## Decision

- An axis, `text-length`, has the values `original` (baseline) and `long`. `long` replaces text in the page and `original` puts it back. No element is added, removed or restyled.
- **Only text that is recognizably data is changed:** a text node that consists entirely of a file path, a file name with a known extension, or a URL. A path may end in a line number. Text in `pre`, form fields, editable content and SVG is left alone.
- **Lengths are realistic:** paths and URLs grow to about 90–130 characters by adding folders, file names to at most 40.
- **It is combined with the other axes.** Every width is tested with both texts, because a long path often breaks a layout only in a range of widths. This doubles the states.
- **It is applied again after the page has settled**, because an app may render again when the width changes and restore its own text.
- It is off by default: `--long-text` on the CLI, `combinedAxes: [textLength]` in the library.

## Why

- The project under test needs no special fixtures.
- The baseline is the page as written, so "fits normally, breaks with a long path" is a high-confidence finding even at the baseline width.
- Lengthening arbitrary text would report breakage that cannot happen, such as a longer version of a fixed button label.

## Consequences and limits

- Names, titles, numbers and other data are not lengthened, because they cannot be told from fixed text by their form.
- Paths inside a sentence, or split over several elements, are not lengthened.
- An app that renders again later than two frames after a resize can still undo the change, without a warning.
- A report does not say which text was changed.
- The GitHub Action has no input for it yet.
