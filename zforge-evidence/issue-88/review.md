# Review of issue-88 (show the customer city on the order list)

Reviewed: `git diff origin/main...HEAD` (src/customers/store.ts, src/orders/pages.ts, src/orders/routes.ts, src/orders/sort.ts, test/orders-list-city.test.ts) against zforge-evidence/issue-88/spec.md.

## Spec compliance

- AC1 (City header after Customer): met. `src/orders/pages.ts` adds `<th>City</th>` between the Customer and Status headers. Test: `test/orders-list-city.test.ts` "shows a City header after the Customer header for the admin" (passed).
- AC2 (city of the order's customer per row): met. `routes.ts` maps each order's `customerId` to `customers.city` through `citiesOf`. Test: "shows each order row with the city of its customer, escaped" (passed).
- AC3 (admin, staff and customer views): met. Tests "shows the City header and only the own city to a customer" and "shows the City header to a staff account" (passed).
- AC4 (escaping): met. The cell uses the `html` template. Test checks `Bergen &lt;Nord&gt; &amp; Co` (passed).
- AC5 (JSON and CSV unchanged): met by code path. The diff does not touch `SUMMARY`, `listOrders`, `listOrderExport`, `getOrder` or the CSV route. The existing tests `test/orders.test.ts`, `test/orders-csv.test.ts` and `test/access-customer.test.ts` pass.
- AC6 (sort links unchanged): met. `sortOrders` is only made generic (`T extends ListedOrder`); its logic and the sort links are unchanged. `test/sort.test.ts` and the existing list tests pass.
- AC7 (test and build pass): met. See test-result.json (exit 0) and test-output.txt: 85 files, 1299 tests passed; `npm run build` exit 0.

## Correctness

- `citiesOf` is parameterised (`ANY($1::int[])`), dedupes ids and returns early on an empty list, so no query runs for an empty order list.
- A customer account only gets cities for customer ids of orders it may already see (`customerOf(account)` scopes `listOrders`), so it does not learn other customers' cities. This is the narrowing the spec allowed.
- `?? ''` covers an order whose customer has no entry; the list still renders.
- `listCustomers` remains in use (`routes.ts:113`, new-order form), so the import is not dead.
- No dead code and no unrelated changes in `src/`. The evidence folder is the only other change.

## Code quality

- The `ListedOrderRow` extension keeps `OrderSummary` and the API types untouched, as the spec asked.
- No open findings. No fixes were needed, so nothing was committed in this stage.

## Cross-ticket clashes

- The run prompt named no other merged changes for this verification, so none were checked.

## Result

APPROVE for the code change. No findings open.
