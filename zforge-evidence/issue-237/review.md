# Review of issue 237: warehouses of one city

## Result

The change does what the spec asks. No problem was found, so no code was changed in this review.

## What was checked

- The list route `GET /api/warehouses` takes an optional `city`. A blank `city` gives the full list, as before.
- The city match ignores letter case and outer spaces, and the whole name must match. Partial names such as "Mill" match nothing.
- `%` and `_` in the city are plain text, so they match nothing.
- The unfiltered list is unchanged. The existing whole-list test still passes without edits.
- No stored data changes and no migration is added.
- The API page (`docs/api.md`) describes the new parameter.

## Findings

- None open. The review found no defect and no change was needed.

## Not checked by a test

- Acceptance criterion 5: drivers read the list on their tablets. A person must confirm this before drivers use it. No test can show it.

## Other points

- A city stored with a leading tab, not a space, would not match: the route trims tabs too, but the stored side is trimmed only of spaces. The spec assumes the API trims city names on input, so this stays within the spec. Not blocking.
- The change touches only the list route, one store function, one docs line and one new test file. It is a low-risk change.
