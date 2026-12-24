# Show the invoice number on the order page

## Why

The order page only said "Invoice", so staff opened the invoice each time a customer asked for its number on the phone. The number should be on the order page.

## What changed

- `getOrder` (`src/orders/store.ts`) reads the invoice id and number in one query and adds `invoiceNumber` to the order: the number, or `null` without an invoice.
- The order page (`src/orders/pages.ts`) shows the number in the invoice link: `Invoice INV-…`. The link still goes to the same invoice page. An order without an invoice looks as before.
- The order JSON responses (create, add-line, place, cancel and ship) gain the additive field `invoiceNumber`, documented in `docs/api.md`.
- Tests: the invoice link test checks the exact stored number; a new test checks that an order without an invoice has no invoice link; new tests check `invoiceId` and `invoiceNumber` in the order JSON on the create, add-line, place, cancel and ship responses.

## How verified

- `bash scripts/test.sh` on the current tree (commit `3dc6ff4`): typecheck clean; vitest 152 tests in 14 files, all passed; pytest 20 passed. `npm run build` completed with no errors.
- The workflow's recorded run (`test-result.json`, exit 0, `test-output.txt`) ran 134 tests in 13 files, from before the merge `f39055f`. The gap of 18 tests is settled: `test/orders-csv.test.ts` is new (17 tests, from `main`, issue-6), and `test/orders.test.ts` has one more test from `main` (`links the CSV export from the orders list`). This commit range (`82a3d38` to `HEAD`) adds no other tests.
- Code review: `/code-review` ran, but its forked run had Bash denied, so it produced no review; the diff was reviewed inline (`review.md`). No defects found.
- Simplify review: `/simplify` ran with four cleanup reviewers; the fixes it found are committed in `41d5811`.
- Security review: `/security-review` was denied by the run's permission mode and did not run; the manual review in `security.md` is the security review for this run.
- Manual checks, read in this stage: `src/app.ts` and `src/web/html.ts` in full; `src/invoices/routes.ts` in full; `src/orders/routes.ts` lines 30-89; grep of `src/orders/store.ts` and `src/customers/routes.ts`. These confirm the access-control and escaping facts in `security.md`.

Acceptance criteria:
- AC1: test/invoices.test.ts "makes an invoice and pays it through the forms" - passed
- AC2: test/invoices.test.ts "makes an invoice and pays it through the forms" - passed
- AC3: test/invoices.test.ts "shows no invoice link for an order without an invoice" - passed
- AC4: test/orders.test.ts "gives the invoice id and number in the order JSON" and "gives a null invoice id and number on the add-line, place and cancel responses without an invoice" - passed
- AC5: manual check, `git diff origin/main...HEAD` shows no change to the order list code - passed
- AC6: `bash scripts/test.sh` and `npm run build` - passed

Not verified: nothing in the acceptance criteria. The order list page has no automated test of its content; AC5 is checked by reading the diff.

## Risk and rollback

Medium tier, as the run. Back-end with an API (`zforge-build`, repository type):
- API change: the order JSON gains the additive field `invoiceNumber` on the create, add-line, place, cancel and ship responses; `docs/api.md` documents it. Clients that compare the whole order object would see the new field. The order list and the CSV export do not change.
- Migrations: none. The number is already stored; the change is one read of an existing column.
- Feature flags: none. The change is additive, so no flag is needed.
- Monitoring and logging: no change.

The change does not change the page's behaviour for an order without an invoice. The app has no login and no per-user access control, which predates this change. The invoice number now also appears in the order JSON of the order actions and on the order page (`GET /orders/:id`), in addition to the invoice page `GET /invoices/:id`, which already showed it to any caller who knows the numeric id. Rollback is a revert of the commits; no data changes need undoing.

## Out of scope

The order list page and the invoice page. Invoice numbering, invoice totals and the invoice service are not changed. Showing only the number as the link text (an open question in the spec, for the requester to decide) is not done here: the link shows "Invoice INV-…" as the spec assumes.

🤖 Generated with [Claude Code](https://claude.com/claude-code)
