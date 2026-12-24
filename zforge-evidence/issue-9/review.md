# Review: show the invoice number on the order page (issue-9)

Method: read `git diff main...HEAD` (2 source files with 7 changed lines, `docs/api.md` with 1 line, `test/` with 25 changed lines), checked each acceptance criterion in `zforge-evidence/issue-9/spec.md` against the code and tests, and read `src/web/html.ts` for escaping and `src/orders/routes.ts`, `src/invoices/routes.ts`, `src/app.ts` for the routes that carry the number.

Skills run in this stage:
- `/code-review` (medium): returned no findings.
- `/simplify`: the diff is small, so the four cleanup angles were checked inline by one reviewer instead of four parallel agents:
  - Reuse: a Grep over `src/` for `FROM invoices`, `invoiceNumber` and `invoice_number` found `getInvoice` in `src/invoices/store.ts` (select by invoice id, `COLUMNS` includes the number). It cannot be used directly, because `getOrder` has the order id and only the invoice id, and calling `getInvoice` from `getOrder` would add a second query. Other matches are the existing lookups and counts. The new `SELECT id, number` in `getOrder` is the one that fits the order-id lookup, so there is nothing to reuse here.
  - Simplification: the `invoiceNumber` line mirrors the existing `invoiceId` line, and no state is redundant. The `SELECT number FROM invoices WHERE order_id` lookup is repeated in two tests, one line each; left as is.
  - Efficiency: the number is added as a column to the query `getOrder` already runs, so there is no extra round trip or extra I/O.
  - Altitude: the field goes on the shared `Order` shape, as the spec decided. There are no special cases layered on shared code.
  - Result: nothing changed. The code was already clean.
- `/security-review`: requested, but the Skill tool was denied by the run's permission mode ("don't ask" mode). Not retried. The security review is the manual one in `security.md`.

## Spec compliance

- AC1 (link shows the number): `src/orders/pages.ts` renders `Invoice ${order.invoiceNumber}`. Covered by `test/invoices.test.ts` "makes an invoice and pays it through the forms", which expects the stored number in the link. Met.
- AC2 (link still goes to `/invoices/<id>`): same line, href unchanged. Met.
- AC3 (no invoice, no link): the conditional is unchanged; `test/invoices.test.ts` "shows no invoice link for an order without an invoice" checks a draft and a placed order. Met.
- AC4 (JSON field): `src/orders/store.ts` adds `invoiceNumber` (number or `null`) in `getOrder`, which all order routes return. `docs/api.md` documents it. Tested for the new-order (`newOrder` helper, `POST /api/orders`) and ship responses only. Met in code; not asserted for the place, cancel and add-line responses.
- AC5 (list page unchanged): no change under the order list code in the diff. Met by inspection.
- AC6 (tests and build pass): `zforge-evidence/issue-9/test-result.json` and `test-output.txt` show exit 0 for `bash scripts/test.sh && npm run build`, 114 tests in 12 files.

## Correctness and code quality

- The new query `SELECT id, number FROM invoices WHERE order_id = $1` is parameterised, and `number` is `NOT NULL` per the spec.
- The test that previously expected the link text `Invoice` now reads the number from the database and expects `Invoice <number>`. Its assertion is exact, so a regression in the text would fail it.
- No dead code or unrelated change in the diff. `package.json`, the lock file, routes and the invoice code are unchanged.

## Findings

No defects found. No findings were fixed in this stage, so nothing was committed here.

Open, not blocking:
- Place, cancel and add-line JSON responses return `invoiceNumber` through the shared `getOrder`, but no test asserts it on those calls. Low risk, since they share the same code path.
- No test covers the content of the order list page. The diff does not touch it.
