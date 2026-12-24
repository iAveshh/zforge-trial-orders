# Review: returns credit note (issue-30)

Review of `git diff origin/main...HEAD` against `zforge-evidence/issue-30/spec.md`, read by hand (no `/code-review` run).

## Spec compliance

- AC1, AC2, AC4 to AC9, AC13, AC14: `test/returns-print.test.ts` asserts the title, heading, customer, line row, total 7.72, no Shipping text, the request sent to the service (title, show_shipping false, no number, before), the 7.72 then 7.71 pair, the single row for a line named twice, a return with no refund, unchanged snapshot of stock, returns, orders, and 404 for unknown and malformed ids. Code: `src/returns/print.ts`, `src/returns/routes.ts`, `src/returns/store.ts` (`getReturn`).
- AC7: `totals_differ` is produced by `checkSameTotals` (`src/invoices/store.ts`) and asserted for each of net, tax and total alone. Code shows the page only when the service's totals match the return's own.
- AC8: `invoice_service_unavailable` covers error status, bad answer, service down, and service that never answers (5 s timeout, test uses a silent server).
- AC3, AC10, AC11: `condition` in request and answers (`src/returns/input.ts`, `src/returns/store.ts`); old `state` refused (`test/returns-input.test.ts`, `test/returns-api.test.ts`).
- AC12: migration `db/migrations/013_return_condition.sql` is a plain rename; `test/returns-condition-migration.test.ts` checks that existing values survive.
- AC15: `invoice-service/server.py` validates `before`, `title`, `show_shipping`; `invoice-service/test_server.py` and `test_totals.py` cover refusal and the unchanged-totals default.
- AC16: `docs/api.md` read; no `state` remains for returns there. No test covers it, so this is a reading check.
- Remaining `state` in source is only the historical CHECK in migration 005 and the rename migration.

## Correctness

- `lineTaxCents` on cumulative pieces (`before + quantity` minus `before`) matches the refund rule in `src/returns/refund.ts` as used through `returnRefundCents`. The Python `line_tax_cents` implements the same rule; with `before` absent or 0 it reduces to the old result.
- `piecesReturnedBefore` counts returns with a smaller id, the same ordering `listReturns` uses.
- A line named twice is grouped into one request line with pieces added; `refundLines` keeps `requested` per return.
- `creditNote` throws a plain `Error` if its own total differs from the refund. That is an internal invariant, not a user-facing case; it would surface as a 500. Acceptable.
- The invoice page keeps its Shipping row when `show_shipping` is absent (`test_without_title_or_show_shipping_the_page_is_the_invoice`).

## Findings

1. Nit (open, not fixed): `src/returns/store.ts` imports `MAX_ID` from `../http/input.js` between the `payments` and `orders` imports, out of the file's import order. Cosmetic.
2. Nit (open, not fixed): the `piecesReturnedBefore` signature in `src/returns/store.ts` is about 125 characters, longer than the rest of the file. Cosmetic.

No correctness defect was found. No finding needed a code change, so nothing was committed for this review.

## Result

Pass. The change meets the spec. Two cosmetic nits remain open.
