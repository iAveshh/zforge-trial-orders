# Review of issue-93 (show the invoice state in the order list)

Reviewed the diff against origin/main (`git diff origin/main...HEAD`): `src/orders/routes.ts`, `src/orders/pages.ts`, `src/orders/sort.ts`, `test/orders-invoice-state.test.ts`, `test/sort.test.ts`.

## Spec compliance

- AC1 (Invoice column header): `src/orders/pages.ts` adds `<th>Invoice</th>` after Status; tested in `test/orders-invoice-state.test.ts` ("has an Invoice column right after Status (AC1)").
- AC2 (none): a missing row in the invoice map becomes `'none'` in `src/orders/routes.ts`; tested ("shows none for a draft and for a placed order with no invoice (AC2)").
- AC3 (open) and AC4 (paid): state comes from `invoices.status`; tested for both states, and for one row per state.
- AC5 (other columns and sort links unchanged): only one `<th>` and one `<td>` are added; the sort links are untouched. Existing sort and orders tests pass.
- AC6 (JSON API and CSV unchanged): `listOrders`, the JSON route and the CSV route are not changed; `test/orders.test.ts` and `test/orders-csv.test.ts` pass.
- AC7 (tests pass, build succeeds): `test-result.json` shows exit 0 for `bash scripts/test.sh && npm run build`; 85 files and 1303 tests passed.
- AC8 (same state as the invoice page): tested against the invoice page's Status line.
- AC9 (customer sees the column, own orders only): the invoice query runs over the ids already filtered by `customerOf(account)`, so no other customer's state is loaded; tested with the two-customer world.

Each requirement has a test. No acceptance criterion is missing.

## Correctness

- The invoice query is parameterized (`ANY($1::int[])`) and is skipped for an empty id list.
- The row type `ListedOrder` gained `invoiceState`; `test/sort.test.ts` was updated to match. Type check passes.
- `invoices` has one row per order (the spec's risk note; `createInvoice` refuses a second one), so the map cannot silently pick one of two rows.

## Code quality

- No dead code, no unrelated changes in `src/` or `test/`.
- The helper `listInvoiceStates` is small and named for what it does.

## Findings

None. No code was changed in this stage, so nothing needed a fix commit.

## Open

None.
