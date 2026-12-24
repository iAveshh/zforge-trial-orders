# Review of issue-9 (verify stage)

Reviewed `git diff origin/main...HEAD` for the code and tests (`src/`, `docs/`, `test/`) against `spec.md`.

## Spec compliance

- AC1 (link shows the invoice number): `src/orders/pages.ts` renders `Invoice ${order.invoiceNumber}`; `test/invoices.test.ts` checks the exact link text with the stored number. Met.
- AC2 (link still goes to `/invoices/<id>`): href unchanged; the same test checks the path. Met.
- AC3 (no invoice, no link): `test/invoices.test.ts` "shows no invoice link for an order without an invoice". Met.
- AC4 (JSON gains `invoiceNumber`, documented): `src/orders/store.ts` adds the field in `getOrder`; `createOrder` returns `getOrder`, so `POST /api/orders` carries it too. `test/orders.test.ts` "gives the invoice id and number in the order JSON" checks the null value on the create response (through the `newOrder` helper, which posts to `/api/orders`) and the value on ship; "gives a null invoice id and number on the add-line, place and cancel responses without an invoice" checks add-line, place and cancel. `docs/api.md` documents it. Met.
- AC5 (order list unchanged): no change to the list code in the diff. Met.
- AC6 (tests and build pass): `test-result.json` exit 0, 152 tests passed, build exit 0. Met.

## Correctness and quality

- `getOrder` now selects `id, number` in one query; the null handling (`invoice?.id ?? null`) keeps the old behaviour without an invoice.
- Type `Order` gained `invoiceNumber: string | null`; the build passes, so no other literal of the type is missing the field.
- No dead code, no unrelated changes in `src/` or `test/`.

## Findings

- None open. No fix was needed, so no commit was made in this stage.

## Not covered by this review

- The evidence files under `zforge-evidence/issue-9/` are the workflow's output and were not reviewed as code.
