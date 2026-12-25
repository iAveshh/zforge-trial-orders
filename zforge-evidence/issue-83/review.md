# Review: price list count (issue-83)

Reviewed the diff against `main` (`src/price-lists/pages.ts`, `test/price-list-pages.test.ts`) against `zforge-evidence/issue-83/spec.md`, and checked it against the spec of issue-81 (`zforge-evidence/issue-81/spec.md`), whose change is merged into `main`.

## Spec compliance

- AC1 (sentence between heading and table, e.g. "4 price lists"): met. `priceListsPage` adds `<p>${lists.length} price list…</p>` directly before the empty-or-table branch. Test: "says how many price lists there are, between the heading and the table".
- AC2 (exactly one list reads "1 price list"): met. The `s` is omitted when `lists.length === 1`. Test: "says 1 price list, not 1 price lists, when there is one".
- AC3 (zero lists reads "0 price lists", empty-state message kept, no table): met. Test: "says there are 0 price lists and shows no table when there are none".
- AC4 (count equals table rows and `GET /api/price-lists`): met. Tests compare the page count with the API length and count `<tbody>` rows.
- AC5 (produced through the `html` template): met. The count is interpolated through `html`, which escapes values.
- AC6 (no other page, API route or doc changes): met. The source diff touches only `src/price-lists/pages.ts` and its test file.

## Clashes with merged changes (issue-81)

- Issue-81 adds `<p class="count">` on the warehouses page (`src/warehouses/pages.ts`). Different page, different template function, no shared name or number. No clash.
- Layout: both sentences sit between the `layout` heading and the table of their own page. Neither changes `layout`, so no layout clash.
- Rules: issue-81 and issue-83 specs state the same singular/plural rule for their own page. They do not contradict each other.
- Observation, not a defect: the price lists sentence has no `class="count"`, while the warehouses sentence does. The spec for this change does not ask for a class, so it is left as is.

## Correctness and quality

- No dead code, no unrelated source changes.
- The zero and one cases use their own `startApp()` so their state is exact, as the spec's Design requires.
- Test run in this verify stage: `bash scripts/test.sh && npm run build` exited 0; 84 test files and 1289 tests passed (`test-result.json`, `test-output.txt`).

## Findings

None. No findings were raised, so none were fixed and none are open.
