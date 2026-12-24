# Review of issue-30 (credit note and condition rename)

Reviewed the diff against origin/main by reading it (`git diff origin/main...HEAD`), not by running `/code-review`.

## Spec compliance

Each acceptance criterion of `spec.md` was checked against the code and the tests:

- AC1 (page title, heading, customer, lines, total): `src/returns/print.ts`, `src/returns/routes.ts`; test "shows the title, the customer, each returned line with its tax, and the refund as the total (AC1)".
- AC2 and AC3 (page made by the service; shown only when totals agree): `creditNote` calls `askInvoiceService` and `checkSameTotals`; request carries `before`, `shipping_cents` 0, `show_shipping` false, title "Credit note", no number.
- AC4 (no Shipping row on the credit note; invoice keeps its row): `invoice-service/render.py` shows the Shipping row only when `show_shipping` is true; tests in `test/returns-print.test.ts` and `invoice-service/test_server.py`.
- AC5 and AC6 (rounding across returns, a line named twice): `invoice-service/totals.py` `line_tax_cents` takes the tax of (before + quantity) minus the tax of before; tests "prints each return of a line after the pieces before it..." (772 then 771) and "prints one row for a line named twice..." (2315).
- AC7 and AC8 (502 `totals_differ`, 502 `invoice_service_unavailable`): `src/invoices/store.ts` and `src/invoices/service.ts`; tests in the "invoice service disagrees or does not answer" block.
- AC9 (unknown or malformed id is 404 `not_found`): `getReturn` in `src/returns/store.ts`; test "answers 404 for an unknown or a malformed return...".
- AC10 and AC11 (`condition` in API, no `state`): `src/returns/input.ts`, `src/returns/store.ts`, `src/returns/routes.ts`; tests in `test/returns-api.test.ts` and `test/returns-input.test.ts`. A grep of `src`, `docs`, `db`, `invoice-service` and `test` finds `state` only in migration 005 (history), migration 013 (the rename itself) and tests that assert it is gone.
- AC12 (column renamed, values kept): `db/migrations/013_return_condition.sql`; test `test/returns-condition-migration.test.ts`.
- AC13 (print changes no stock, refund or order status): test "changes no stock, refund or order status when it prints (AC13)".
- AC14 (print works before a refund): test "prints a return that is not refunded, with no invoice yet (AC14)".
- AC15 (invoice service validation of `before`, `title`, `show_shipping`): `invoice-service/server.py`; tests in `invoice-service/test_server.py` and `test_totals.py` (pytest, 43 passed).
- AC16 (docs): `docs/api.md` updated; a grep finds no `state` for returns in it.

No criterion is unmet by the code I read.

## Correctness and code quality

- The per-line tax rule in the app (`lineTaxCents` on cumulative pieces) matches the Python rule, and the test with 772 and 771 passes on both sides, so the app and the service agree.
- `piecesReturnedBefore` counts returns with a lower id, the same order the refund uses for earlier returns.
- All new SQL is parameterised. The id is checked against `MAX_ID` before the query.
- A failed internal check in `creditNote` (the page's own total differs from `returnRefundCents`) throws a plain Error, which becomes a 500. This should not happen once the rule is shared; it is an invariant check, not a user path.

## Findings

1. Nit, not fixed, open: `src/web/layout.ts` and `src/app.ts` now put a `data-code` attribute on every HTML error page, not only on the print route. The change is additive and the tests need it for AC7 to AC9, but the spec does not ask for it on the other pages. Left as is; the requester may want it scoped.
2. Nit, not fixed, open: the `totals_differ` message reads "so nothing was saved". On the print route nothing is saved, so the text is accurate, but it was written for invoices.
3. Checked and closed: migration 012 (`012_order_warehouse.sql`, from the merged main) is on this branch, so 013 follows it in order. No action needed.
4. Pre-existing, outside this change: the plan and spec recorded the HTML error pages as a deviation from the JSON error shape. Not a defect.

No finding was fixed in code during this run, so nothing needed a commit.
