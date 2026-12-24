# Review: show the invoice number on the order page (issue-9)

Method: read `git diff main...HEAD` (`src/orders/store.ts` +3/-1, `src/orders/pages.ts` +2/-1, `docs/api.md` +1/-1, plus additions in `test/invoices.test.ts` and `test/orders.test.ts`). Checked each acceptance criterion in `zforge-evidence/issue-9/spec.md` against the code and tests, and read `test/helpers/orders.ts` to confirm that `newOrder` posts to `POST /api/orders`.

Skills in this stage:
- `/code-review` (low): did not complete. The forked run was denied Bash ("don't ask" mode), so it could not read the diff. The review below is inline, by one reviewer, on the full diff.
- `/simplify` was invoked in this stage and ran. The diff is 48 changed lines in five files (7 in source, 2 in `docs/api.md`, 39 in tests), so the four cleanup angles were checked inline by one reviewer, not with four agents. Each angle has a check:
  - Reuse: `getInvoice` in `src/invoices/store.ts` selects by invoice id, while `getOrder` has the order id, so it cannot be reused without a second query. The new `SELECT id, number FROM invoices WHERE order_id` is the fitting lookup.
  - Simplification: the `invoiceNumber` line mirrors the existing `invoiceId` line. The `SELECT number ... WHERE order_id` lookup appears in two tests; left as is.
  - Efficiency: the number is an extra column on the query `getOrder` already runs. No extra round trip.
  - Altitude: the field goes on the shared `Order` shape, as the spec decided. No special cases.
  - Result: nothing changed; no code edits, so nothing was committed in this stage.
- `/security-review`: invoked; the Skill call was denied ("don't ask" mode), so it did not run. The manual review in `security.md` is the security review for this run.

## Spec compliance

- AC1 (link shows the number): `src/orders/pages.ts` renders `Invoice ${order.invoiceNumber}`. `test/invoices.test.ts` "makes an invoice and pays it through the forms" expects `<a href="${path}">Invoice ${number}</a>` with the number read from the database. Met.
- AC2 (link still goes to `/invoices/<id>`): same line, href unchanged, and the same test checks the path. Met.
- AC3 (no invoice, no link): the conditional is unchanged. `test/invoices.test.ts` "shows no invoice link for an order without an invoice" checks a draft and a placed order for no `href="/invoices/`. Met.
- AC4 (JSON field on the five order routes): `getOrder` adds `invoiceNumber` (number or `null`), and every order route returns it. `test/orders.test.ts` covers `POST /api/orders` (through `newOrder`, draft has `invoiceNumber: null`), `POST /api/orders/:id/lines`, `place`, `cancel` (test "gives a null invoice id and number on the add-line, place and cancel responses without an invoice") and `ship` (test "gives the invoice id and number in the order JSON", where the number equals the stored one). `docs/api.md` documents the field. Met.
- AC5 (list page unchanged): no change under the order list code in the diff. Met by inspection.
- AC6 (tests and build pass): this stage ran `bash scripts/test.sh` on the current branch: typecheck clean, 134 tests in 13 files passed, 20 pytest passed; `npm run build` completed with no errors (no exit code was shown for the build in this stage). The workflow's earlier record (`test-result.json`, exit 0, `test-output.txt`) ran on the tree before the latest test commit and shows 133 tests; the extra test is in `bda8713`. Met.

## Correctness and code quality

- The new query `SELECT id, number FROM invoices WHERE order_id = $1` is parameterised, and `invoices.number` is `NOT NULL` (spec, `db/migrations/003_invoicing.sql`), so the `?? null` fallback only applies when there is no invoice.
- The number is interpolated only inside the `invoiceId !== null` branch, and `html` escapes it.
- The updated test asserts the exact link text, so a regression in the text fails it.
- No dead code or unrelated change in the diff. No changes to `package.json`, the lock file, routes or the invoice code.

## Findings

No defects found. Nothing was changed in this stage, so nothing was committed here.

The AI reviewer's findings in `zforge-evidence/issue-9/ai-review.json` (round 1):
- `t-json-responses` (medium, place, cancel and add-line responses not asserted): resolved by commit `bda8713`, test "gives a null invoice id and number on the add-line, place and cancel responses without an invoice" in `test/orders.test.ts`. The AI record still reads open until the reviewer runs again on this code.
- `pr-test-counts` (medium, PR gave 114 tests in 12 files): resolved by the `pr.md` rewrite, which now gives the counts this stage ran (134 tests in 13 files, plus 20 pytest).
- `d-link-text` (decision, open): whether the link should show only the number, or "Invoice" plus the number. Open for a person to decide on the pull request. The current code shows "Invoice INV-…" (the spec's assumption). `zforge-evidence/issue-9/ai-review-posted.json` records only GitHub review ids and body hashes, with no answer to this question, so the link text follows the spec.

Open, not blocking: `d-link-text` (a decision for the requester, see above). No defects are open.
