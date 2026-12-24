# Show the invoice number on the order page

## Why

The order page only said "Invoice", so staff opened the invoice each time a customer asked for its number on the phone. The number should be on the order page.

## What changed

- `getOrder` (`src/orders/store.ts`) reads the invoice number with the invoice id and adds `invoiceNumber` to the order: the number, or `null` without an invoice.
- The order page (`src/orders/pages.ts`) shows the number in the invoice link: `Invoice INV-…`. The link still goes to the same invoice page. An order without an invoice looks as before.
- The order JSON responses gain the additive field `invoiceNumber`, documented in `docs/api.md`.
- Tests: the invoice link test expects the number; a new test checks that an order without an invoice has no invoice link; a new test checks `invoiceId` and `invoiceNumber` in the order JSON.

## How verified

`bash scripts/test.sh` (type check and 114 tests in 12 files) and `npm run build` both exited 0 (`test-result.json`). The review (`review.md`) found no open issues. The security review (`security.md`) is a manual review of the diff, because the `/security-review` skill was not permitted in this run.

Acceptance criteria:
- AC1: test/invoices.test.ts "makes an invoice and pays it through the forms" - passed
- AC2: test/invoices.test.ts "makes an invoice and pays it through the forms" - passed
- AC3: test/invoices.test.ts "shows no invoice link for an order without an invoice" - passed
- AC4: test/orders.test.ts "gives the invoice id and number in the order JSON" (asserts POST /api/orders and the ship response only) - not verified
- AC5: no test covers the order list page; the change does not touch it - not verified
- AC6: `bash scripts/test.sh` and `npm run build` (test-result.json, exit 0) - passed

Not verified: the place, cancel and add-line JSON responses return the same `getOrder` object, but no test asserts `invoiceNumber` on them separately. The order list page has no test of its content.

## Risk and rollback

Medium tier, as the run. The change adds one additive API field and changes one page's link text, with no data changes. Clients that compare the whole order object would see the new field. The app has no login or per-user access control, a gap that predates this change. The invoice number is now also in the order JSON returned by the POST order routes, and on the order page (`GET /orders/:id`), which has no origin check. The number was already shown on the invoice page `GET /invoices/:id` to any caller who requests its id (ids are numeric), so this change adds no new data source, only more places it appears. Rollback is a revert of the commit; no data changes need undoing.

## Out of scope

The order list page and the invoice page. Invoice numbering, invoice totals and the invoice service are not changed.
