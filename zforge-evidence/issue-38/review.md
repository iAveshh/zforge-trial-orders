# Review of issue-38 (agreed price on the invoice)

Reviewed by reading `git diff origin/main...HEAD` (27 files) against `zforge-evidence/issue-38/spec.md`. The `/code-review` skill was not run; this is a manual read.

## Spec compliance

- AC1, AC2, AC4: `src/orders/store.ts` `addLine` sets `agreed_price` and `normal_price_cents` in the same INSERT that prices the line. Covered by `test/order-line-prices.test.ts` (agreed, equal-price list, not agreed, values kept after later price changes).
- AC3: migration `db/migrations/010_agreed_prices.sql` gives existing rows `false` and `NULL`. Covered by `test/agreed-prices-migration.test.ts`.
- AC5, AC6: label in the product cell, in `src/invoices/pages.ts` and `invoice-service/render.py` (`product_cell`). Covered by `test/invoices.test.ts` and `invoice-service/test_server.py::test_agreed_line_shows_the_normal_price_in_the_product_cell`.
- AC7, AC8, AC11: non-agreed and pre-010 lines render unchanged. Covered by the golden-copy tests (`test/fixtures/invoice-page.golden.html`, `invoice-service/golden/plain-order.html`) and `test/invoices.test.ts`.
- AC9: totals untouched; the existing invoice tests pass unchanged (498 passed).
- AC10: `invoice-service/server.py` `read_invoice` validates `agreed_price` (bool), `normal_price_cents` (whole, not negative) and the agreed-needs-normal rule (400 `invalid_input`). Covered by `test_refuses_bad_agreed_price_facts` and `test_plain_order_renders_as_before`.

## Correctness and quality

- The `numbers_from` change from 1 to 0 in `render.py` is correct, because the product cell is now emitted separately; the golden test confirms non-agreed output is unchanged.
- The invoice page expression yields `false` for non-agreed lines; the golden test shows it renders nothing.
- Label text is escaped in the Python renderer; the TypeScript page uses the `html` tag for escaping.
- No dead code or unrelated changes seen. `zforge-evidence/**` and `zforge-work/**` are workflow files.

## Findings

None requiring a code change. No finding was fixed in this run, so none is open.

## Result

APPROVE for human review. Tests: 498 passed, typecheck and build exit 0 (`zforge-evidence/issue-38/test-result.json`).
