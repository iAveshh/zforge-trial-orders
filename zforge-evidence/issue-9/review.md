# Review of issue-9 (invoice number on the order page)

Reviewed `git diff origin/main HEAD` for the source, docs and test changes, against `zforge-evidence/issue-9/spec.md`.

## Spec compliance

- AC1 (link shows the number): `src/orders/pages.ts` renders `Invoice ${order.invoiceNumber}`; `test/invoices.test.ts` checks the link text with the stored number. Met.
- AC2 (link still points to `/invoices/<id>`): unchanged href; the same test checks the path. Met.
- AC3 (no invoice, page unchanged): the invoice link is only rendered when `invoiceId` is not null; `shows no invoice link for an order without an invoice` covers a draft and a placed order. Met.
- AC4 (JSON gains `invoiceNumber`): not verified as a whole. `getOrder` returns the field, and the order routes return that object unchanged. The test `gives the invoice id and number in the order JSON` asserts `POST /api/orders` (draft, null) and the ship response only. Place, cancel and add-line are not asserted. `docs/api.md` documents the field.
- AC5 (order list unchanged): not verified. The diff does not touch the list page, but no test covers the HTML list page. The JSON list test ("starts as a draft and lists the newest first") checks only `/api/orders`.
- AC6 (tests and build pass): see `test-result.json` (exit 0). Met.

## Correctness

- The new `invoices.number` value is `NOT NULL`, so `invoiceNumber` is non-null whenever `invoiceId` is non-null.
- `html` escapes every interpolated value (`src/web/html.ts`), so the number is escaped on the page.
- The `Order` type change compiles: `npm run build` passes.

## Code quality

- No dead code, no unrelated changes. The only source edits are the three in the spec.

## Review tools

- `/code-review` (default level, read-only): no findings. It checked the query and the null mapping, the escaping, every caller of `Order`, and the tests and docs.
- `/simplify`: reviewed directly on the four angles (reuse, simplification, efficiency, altitude), not with four agents, because the source change is three lines. No changes were needed; the working tree is unchanged.
- `/security-review`: denied by this run's permission mode, so not run. The manual review in `security.md` stands in for it, and that is stated there.

## Findings

None open. No fix commits were needed in this run.
