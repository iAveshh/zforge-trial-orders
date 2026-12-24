# Review: warehouses page (issue-44)

Reviewed the diff against origin/main (src/warehouses/pages.ts, routes.ts, store.ts, src/web/layout.ts, test/warehouses-page.test.ts, test/stock-report.test.ts) against spec.md.

## Spec compliance

- AC1 to AC4 (overview page, add form, name_taken, invalid_input): routes.ts GET/POST /warehouses use listWarehouses, readWarehouse and addWarehouse; tests cover each criterion.
- AC5 to AC7 (warehouse page, 404 for unknown or malformed id, move form and notes): pages.ts and store.ts getWarehouse/listWarehouseProducts; movable filter is quantity > 0; notes for no movable product and no other warehouse.
- AC8 to AC9 (transfer): POST /warehouses/:id/transfers builds the fields with fromTransferForm, which puts fromWarehouseId last so a posted value cannot override the path id; checks both warehouses exist with getWarehouse before transferStock; tests cover success, refusals and the posted fromWarehouseId case.
- AC10 (nav link after Products on every page): layout.ts adds the link; stock-report test regex updated to include it.
- AC11 (GET changes nothing): test present.
- AC12 (escaping): html template escapes names; test present.
- AC13 (API unchanged): no change to the /api routes; existing API tests pass.

## Correctness

- SQL in listWarehouseProducts is parameterised ($1) and joins product_stock to products; rows with quantity 0 are kept, as the spec asks.
- Transfer validation runs before transferStock, so an unknown warehouse answers 404 rather than reaching the store.
- No edge case found without a test that was not already covered by the spec's list.

## Code quality

- No dead code or unrelated change found. The stock-report test change is the required nav-regex update.
- The spec's module layout (pages.ts, routes.ts, store.ts) is followed.

## Findings

None requiring a fix. No commits were made in this stage. Nothing is left open.
