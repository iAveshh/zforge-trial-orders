# Review

## Scope

Diff against `origin/main` (`git diff origin/main...HEAD`): `src/orders/filter.ts` (new), `src/orders/pages.ts`, `src/orders/routes.ts`, and the tests `test/filter.test.ts`, `test/orders-status-filter.test.ts`, `test/orders-status-page.test.ts`. The `zforge-evidence/issue-89/` files are workflow output and were not reviewed as code.

## Spec compliance

- AC1 (each status shows only its own orders): covered by `test/orders-status-filter.test.ts`, "shows only the … orders (criterion 1)". Met.
- AC2 (links All, Draft, Placed, Shipped, Cancelled above the list): `test/orders-status-page.test.ts`, "the status links of the order list". Met.
- AC3 (no `status` shows all): "lists all four orders with no status (criterion 3)". Met.
- AC4 (unknown status shows all): "lists all four orders for an unknown status or a repeated status (criterion 4)". Met.
- AC5 (filter and sort combine; sort links keep `status`): "combines the status with the sort…" and "the sort links of the order list keep the filter". Met.
- AC6 (customer sees only own orders with that status; no "New order"): "shows a customer only its own orders with that status…". Met. The customer scope (`customerOf`) is applied before `filterByStatus` in `src/orders/routes.ts`.
- AC7 (API and CSV unchanged): "the order API ignores the status filter (criterion 7)". Met. `src/orders/routes.ts` only changes the HTML list route.

## Correctness

- `parseStatusFilter` returns a status only for exactly one `status` value that is a known status. Empty, unknown, differently cased and repeated values give no filter, as the spec requires.
- `filterByStatus` returns a new array and does not mutate its input.
- `ordersPage` takes the status and sort as parameters. Its only caller, the route in `src/orders/routes.ts`, passes both. `npm run build` and the typecheck in `scripts/test.sh` pass, so no other caller is out of date.
- The status value placed in the sort links and status links comes only from the fixed `STATUSES` list, never from the raw query string, so no new escaping concern arises.

## Code quality

- No dead code, no unrelated changes. The diff is 13 lines in a new helper, 41 lines changed in `pages.ts`, and 7 lines in the route.
- Edge cases covered: empty `status=`, repeated `status`, letter case, and a customer account.

## Findings

No findings need a fix. Nothing was changed in the code for this review, so no commit was needed.

- Open, not a defect: the spec's open question about whether the CSV download should follow the status filter. The spec assumes no for this change, and the code matches that assumption. A follow-up is possible if the requester wants it.
