# Show the invoice number on the order page

## Why

The order page only said "Invoice", so staff opened the invoice each time a customer asked for its number on the phone. The number should be on the order page.

## What changed

- `getOrder` (`src/orders/store.ts`) reads the invoice number with the invoice id and adds `invoiceNumber` to the order: the number, or `null` without an invoice.
- The order page (`src/orders/pages.ts`) shows the number in the invoice link: `Invoice INV-…`. The link still goes to the same invoice page. An order without an invoice looks as before.
- The order JSON responses (create, add-line, place, cancel and ship) gain the additive field `invoiceNumber`, documented in `docs/api.md`.
- Tests: the invoice link test expects the number; a new test checks that an order without an invoice has no invoice link; new tests check `invoiceId` and `invoiceNumber` in the order JSON on the create, add-line, place, cancel and ship responses.

## How verified

- `bash scripts/test.sh` on the current branch: type check clean; vitest 134 tests in 13 files, all passed; pytest 20 passed. `npm run build` completed with no errors. The workflow's own run (`test-result.json`, `test-output.txt`) predates the latest test commit (`bda8713`, which adds one test) and shows 133 tests; the 134th is the add-line, place and cancel test.
- Code review: the `/code-review` skill did not complete, because Bash was denied to the forked run. The diff was reviewed inline instead (`review.md`), and that review found no defects.
- Simplify review: `/simplify` ran; the four angles were checked inline by one reviewer (small diff); nothing changed.
- Security review: `/security-review` was invoked and denied by the run's permission mode, so it did not run; the manual review in `security.md` is the security review for this run.
- Manual checks: the route files and the HTML escaping helper were read to confirm the access-control facts in `security.md`.

Acceptance criteria:
- AC1: test/invoices.test.ts "makes an invoice and pays it through the forms" - passed
- AC2: test/invoices.test.ts "makes an invoice and pays it through the forms" - passed
- AC3: test/invoices.test.ts "shows no invoice link for an order without an invoice" - passed
- AC4: test/orders.test.ts "gives the invoice id and number in the order JSON" (create and ship responses) and "gives a null invoice id and number on the add-line, place and cancel responses without an invoice" (test/orders.test.ts, added after the workflow's earlier run) - passed
- AC5: manual check, `git diff main...HEAD` shows no change to the order list code - passed
- AC6: `bash scripts/test.sh` (this stage: 134 tests passed, 20 pytest passed) and `npm run build` (this stage: completed with no errors) - passed. The workflow's earlier record (`test-result.json`, exit 0) ran before the latest test commit and shows 133 tests.

Not verified: nothing in the acceptance criteria. The order list page has no automated test of its content; AC5 is checked by reading the diff.

## Risk and rollback

Medium tier, as the run. The change adds one additive API field and changes one page's link text, with no data changes. Clients that compare the whole order object would see the new field. The app has no login and no per-user access control, which predates this change. The invoice number now also appears in the order JSON returned by the order routes and on the order page (`GET /orders/:id`). The app refuses a POST whose Origin header names another host; a POST with no Origin header is allowed, and GET requests are not checked. The number was already shown on the invoice page `GET /invoices/:id` to any caller who requests its numeric id, so this change adds no new data source, only more places it appears. Rollback is a revert of the commit; no data changes need undoing.

## Out of scope

The order list page and the invoice page. Invoice numbering, invoice totals and the invoice service are not changed. Showing only the number as the link text (an open question in the spec, for the requester to decide) is not done here: no answer is recorded, so the link shows "Invoice INV-…" as the spec assumes.

🤖 Generated with [Claude Code](https://claude.com/claude-code)
