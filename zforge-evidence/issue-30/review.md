# Review: returns credit note (issue-30)

Review of `git diff origin/main...HEAD` (32 files, +1331 / -79) against `zforge-evidence/issue-30/spec.md`.

## Spec compliance

Each acceptance criterion was checked against the code and the tests tagged with it (test names carry the AC numbers):

- AC1 to AC9 (print route, page content, invoice service request, no Shipping row, rounding of a second return, line named twice, totals refused, service down, unknown id): covered by `test/returns-print.test.ts` (AC1, AC4 to AC9, AC13, AC14) and `test/returns-api.test.ts`. Code: `src/returns/print.ts`, `src/returns/routes.ts`.
- AC10 and AC11 (`condition` in request and answers, old `state` refused): `test/returns-api.test.ts`, `test/returns-input.test.ts`, `test/returns-refund.test.ts`. Code: `src/returns/input.ts`, `src/returns/store.ts`.
- AC12 (column renamed by migration 013, values kept): `test/returns-condition-migration.test.ts`, `test/returns-migration.test.ts`. Code: `db/migrations/013_return_condition.sql`.
- AC15 (invoice service `before`, `title`, `show_shipping` validation and defaults): `invoice-service/test_server.py`, `invoice-service/test_totals.py`.
- AC16 (docs): checked by reading `docs/api.md`; no `state` remains for returns in the docs. No test covers it.
- Remaining `state` references in source are only the `CHECK` in migration 005 (historical) and the rename migration itself.

## Correctness

- The app's own totals (`net`, `tax` per line on cumulative pieces, `total = net + tax`) match `returnRefundCents` for the return; the code refuses to build the page when they differ, and `checkSameTotals` refuses the service's answer when they differ (AC7).
- `piecesReturnedBefore` counts only returns with a smaller id, the same order `listReturns` uses, so the `before` value matches the refund rule.
- Lines named twice are grouped into one request line with the pieces added (AC6).
- `getReturn` rejects unknown and malformed ids with `notFound` before the query (AC9).
- The invoice service's `line_tax_cents` is taken on `before + quantity` minus `before`, rounded half up per step, which matches the app's `lineTaxCents`. With `before` absent the result is unchanged (checked by `test_totals.py`).
- The invoice page keeps its Shipping row when `show_shipping` is absent (`test_without_title_or_show_shipping_the_page_is_the_invoice`).

## Findings

1. Nit (open, not fixed): `src/returns/store.ts` imports `MAX_ID` from `../http/input.js` between the `payments` and `orders` imports, out of the file's import order. Cosmetic only.
2. Nit (open, not fixed): `piecesReturnedBefore` in `src/returns/store.ts` has a signature line of about 125 characters, longer than the rest of the file. Cosmetic only.

No correctness defect was found. No finding needed a code change, so nothing was committed for this review.

## Result

Pass. The change meets the spec. Two cosmetic nits remain open.
