# Review of issue-88 (City column on the order list)

Reviewed the diff against `main` against the spec (`zforge-evidence/issue-88/spec.md`), the plan and the test output. The source diff covers `src/customers/store.ts`, `src/orders/routes.ts`, `src/orders/pages.ts`, `src/orders/sort.ts` and `test/orders-list-city.test.ts`.

## Spec compliance

- AC1 (City header after Customer): met. `src/orders/pages.ts` adds `<th>City</th>` after the Customer header; the test checks the order of the headers.
- AC2 (city of the order's customer on each row): met. `citiesOf` loads the cities of the customers of the listed orders in one parameterized query; the route sets `customerCity` per row.
- AC3 (admin, staff and customer views): met. The test covers the admin, staff and customer sessions. A customer sees only the cities of the customers of its own listed orders, because `citiesOf` receives only ids of the orders the viewer may see.
- AC4 (escaping): met. The city goes through the `html` template; the test uses `Bergen <Nord> & Co` and checks the escaped output.
- AC5 (JSON API and CSV unchanged): met by code path. `listOrders`, `SUMMARY`, `listOrderExport`, `getOrder` and the OrderSummary type are not in the diff. The CSV header is unchanged.
- AC6 (sort links): met. `sortOrders` is only made generic (`<T extends ListedOrder>`); the comparison logic is unchanged. `test/sort.test.ts` and the list sort tests in `test/orders.test.ts` pass.
- AC7 (test and build): met. `bash scripts/test.sh` exit 0 (85 files, 1299 tests passed); `npm run build` exit 0.

## Correctness and code quality

- No dead code. `listCustomers` is still imported in `routes.ts` and used elsewhere, and the build type check passes.
- Edge cases: an order whose customer has no entry in the city map gets an empty string (`?? ''`); the map is empty when there are no orders, and `citiesOf` returns early for an empty id list.
- The change is additive to `customers/store.ts`: `citiesOf` is new, `listCustomers` is unchanged.
- No unrelated changes in the source diff.

## Clashes with merged changes (issue-101, issue-90)

- issue-101 (pricing split into `src/pricing/totals.ts`): no overlap. This change does not touch pricing modules or their importers; the build passes with the merged imports.
- issue-90 (Lines column, `lineCount` on `ListedOrder`): no name or layout clash. The City header sits between Customer and Status; the Lines header stays between Delivery and Total. The test in `test/orders.test.ts` (Lines between Delivery and Total) still matches. `ListedOrderRow` extends `ListedOrder`, so `lineCount` is kept.
- Rules: the issue-90 spec puts the number columns right-aligned; the City column is text and is not right-aligned, which matches the spec for this ticket. No contradiction.

## Open findings

None open. No code change was needed in this review, so nothing was committed for it.
