# Review: issue-89 (filter the order list by status), verify stage

Change list: `zforge-work/changed-files.txt` (written by the workflow). The code change is `src/orders/filter.ts` (new), `src/orders/pages.ts`, `src/orders/routes.ts`, and the tests `test/filter.test.ts`, `test/orders-status-filter.test.ts`, `test/orders-status-page.test.ts`. The rest of the branch is evidence.

## Spec compliance

Each acceptance criterion in `spec.md` has a test that passed in the recorded run (`test-output.txt`, `test-result.json`, exit 0):

- AC1 (filter to each of the four statuses): `test/orders-status-filter.test.ts`, "shows only the <status> orders (criterion 1)". Met.
- AC2 (links All, Draft, Placed, Shipped, Cancelled; All goes to `/orders`): `test/orders-status-page.test.ts`. Met.
- AC3 (no status shows all): met.
- AC4 (unknown or repeated status shows all): `parseStatusFilter` returns undefined when `getAll('status')` has more than one value or the value is not in `STATUSES`. Met.
- AC5 (status and sort combine; sort links keep `status`): `listHref` in `src/orders/pages.ts`. Met.
- AC6 (customer sees only own orders with that status, no "New order"): the route applies `customerOf(account)` before `filterByStatus`. Met.
- AC7 (API and CSV unchanged): `src/orders/routes.ts` changes only the HTML list route; the API and CSV tests pass. Met.

## Correctness

- Edge cases: an empty `status=` value, a capitalised value and a repeated `status` are covered by `test/filter.test.ts`.
- `filterByStatus` returns a copy and does not change its input, and this is tested.
- The `ordersPage` signature change has one caller (`src/orders/routes.ts:114`). `test/` does not call `ordersPage`. The build type-checks it.
- No dead code, no unrelated changes in `src/`.

## Clashes with merged tickets

Specs read (data only): issue-101, issue-102, issue-104, issue-106, issue-88, issue-90, issue-96.

- issue-88 (City column) and issue-90 (Lines column): both are present in `src/orders/pages.ts` (City at line 67, Lines at lines 58 and 71). The merge kept them and the status filter. No clash.
- issue-101 (totals moved to `src/pricing/totals.ts`) and issue-102 (empty order costs 0): this change does not touch pricing, so no clash.
- issue-104 (csv-stringify export) and issue-96 (discount code field): this change does not touch the CSV code or the order fields. No clash.
- issue-106 (removal of `shortCode`): no shared names. No clash.
- Name check: `src/orders/filter.ts` and `test/filter.test.ts` are new files. No existing module of the same name clashes.

## Findings

1. Nit, open, not fixed: `test/orders-status-page.test.ts` has an unsorted import block, and the customer setup line is longer than the other lines in the file. This is formatting only; no behaviour depends on it. Left open. Not blocking.

No finding blocks this change.
