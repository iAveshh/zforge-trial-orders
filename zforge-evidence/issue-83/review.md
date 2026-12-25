# Review: issue-83, price list count

Base: origin/main. Diff: `src/price-lists/pages.ts` (+2/-1) and `test/price-list-pages.test.ts` (+47). No other source or documentation file changed.

## Spec compliance

- AC1 (sentence between heading and table, one or more lists): met. The `<p>` is placed directly in the `priceListsPage` template before the empty-or-table branch. Test: `price list count` / "says how many price lists there are, between the heading and the table".
- AC2 (exactly one list reads "1 price list"): met. The suffix is `s` unless `lists.length === 1`. Test: `price list count with zero or one list` / "says 1 price list, not 1 price lists, when there is one".
- AC3 (zero lists reads "0 price lists" and keeps the empty-state message, no table): met. Test: "says there are 0 price lists and shows no table when there are none".
- AC4 (count equals table rows and `GET /api/price-lists`): met. Tests: "says how many price lists..." compares against the API length; "counts one row in the table for each price list" compares against table rows.
- AC5 (escaped through the HTML template): met by code reading. The count is interpolated through `html`, as the rest of the page is. No test asserts escaping; the value is an integer.
- AC6 (no other page, route or doc changes): met. The diff shows no change to routes, `/api/price-lists`, `docs/api.md` or other pages.

## Correctness

- `lists.length` is the same array the table is built from, so the count and the rows cannot disagree.
- Zero and one cases use fresh `startApp()` instances, so they do not depend on the shared app's state. Both call `own.stop()` in `finally`.
- The row-count test splits on `<tbody>` and `<tr>`. The header row lives in `<thead>`, so it is not counted.

## Edge cases and error paths

- Zero lists: covered. One list: covered. Many lists: covered by the shared-app tests.
- No error path is added. A failing database read is handled by the existing route code, which this change does not touch.

## Code quality

- No dead code, no unused imports, no unrelated changes.
- Findings: none that need a fix.

## Open items

- None in the code. The spec's open question (show "0 price lists" or hide it) is answered in the spec as "show it"; a reviewer may still ask for the other behaviour in a PR comment.
