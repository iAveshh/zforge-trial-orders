# Review: show the invoice number on the order page (issue-9)

Scope: the committed diff `origin/main...HEAD` (source, docs and tests), including the fix commits `41d5811` (simplify fixes) and `3dc6ff4` (exact-number test restored), both pushed to `zforge/issue-9` in this stage. `zforge-work/changed-files.txt` lists the five files of the change; both fix commits touch only files on that list.

## Skill attempts in this stage

- `/code-review` (low): ran, but the forked run had Bash denied ("don't ask" mode), so it never read the diff and produced no review. The inline review below, by one reviewer on the full diff, is the only code review in this stage.
- `/security-review`: not run. The Skill call was denied ("Permission to use Skill has been denied because Claude Code is running in don't ask mode"). The manual review in `security.md` stands in for it.
- `/simplify`: ran. Four cleanup reviewers ran in parallel, one per angle (reuse, simplification, efficiency, altitude). Their findings were merged, and the fixes below were applied and committed.

## Simplify findings and how each was resolved

1. Redundant query in `test/orders.test.ts`: the test re-read the invoice number with raw SQL, while the line above already compared `shipped.json.invoiceNumber` with the number from the invoice response. Fixed: the query was removed. Resolved, commit `41d5811`.
2. Duplicate SQL in `test/invoices.test.ts`: `41d5811` matched the link with a pattern, which checked the format but not the value. Resolved by `3dc6ff4`, which restores the exact check (see below).
3. Repeated `rows[0]` indexing in `src/orders/store.ts`: the invoice row is now read once, and both fields are derived from it with `?.` and `?? null`. Resolved, commit `41d5811`.
4. Wordy API doc sentence in `docs/api.md`: shortened. Resolved, commit `41d5811`.
5. Efficiency: no added query or round trip on any production path. No change needed.
6. Reuse: no existing helper in `src/` builds the invoice link or looks up an invoice by order id; `getInvoice` selects by invoice id. No change.
7. Altitude: a single invoice lookup feeds both fields, and the change is contained (no other code builds `Order`). No change.

Skipped, pre-existing and outside this diff: `getOrder` awaits its four reads one after another, and they could run under `Promise.all`. This is not part of the change, so it is not counted.

## The AC1 test

The page test checks the exact link, `<a href="${path}">Invoice ${number}</a>`, where `number` is read from the database (`SELECT number FROM invoices WHERE order_id = $1`), so a link showing another invoice's number fails. There is no GET route returning one order as JSON (only the HTML page `GET /orders/:id`), so the stored value is the source. Commit `3dc6ff4`.

## Test runs

- `bash scripts/test.sh` on `3dc6ff4` (this stage): typecheck clean, 14 test files and 152 tests passed, pytest 20 passed. `npm run build`: no errors.
- The workflow's recorded run (`test-result.json`, `at` 14:18:54Z, and `test-output.txt`) shows 13 files and 134 tests, from before the merge `f39055f`. Those files describe that earlier run, not the current commit.
- The 18-test difference is settled. `git diff 82a3d38 HEAD -- test` (82a3d38 is the last commit before the recorded run) shows: `test/orders-csv.test.ts` is new, with 17 `it(` tests (issue-6, from `main`); and `test/orders.test.ts` gains one test, `links the CSV export from the orders list`, also from `main`. The commits in this stage add no tests. 134 + 18 = 152.

## Spec compliance

- AC1 (link shows the number): `src/orders/pages.ts` renders `Invoice ${order.invoiceNumber}`. `test/invoices.test.ts` "makes an invoice and pays it through the forms" checks the exact link with the stored number. Met.
- AC2 (link still goes to `/invoices/<id>`): same line, href unchanged, and the same test checks the path. Met.
- AC3 (no invoice, no link): the conditional is unchanged; `test/invoices.test.ts` "shows no invoice link for an order without an invoice" checks a draft and a placed order for no `href="/invoices/`. Met.
- AC4 (JSON field on the order routes): `getOrder` adds `invoiceNumber` (number or `null`). `test/orders.test.ts` "gives the invoice id and number in the order JSON" covers create and ship, and "gives a null invoice id and number on the add-line, place and cancel responses without an invoice" covers add-line, place and cancel. `docs/api.md` documents the field. Met.
- AC5 (list page unchanged): the diff has no change under the order list code, and the list and CSV use `OrderSummary`, which has no `invoiceNumber`. Met.
- AC6 (tests and build pass): `bash scripts/test.sh` and `npm run build` pass on the current tree (see above).

## Correctness and code quality

- The new query is parameterised. `invoices.number` is `NOT NULL` (spec, `db/migrations/003_invoicing.sql`), so the `?? null` fallback only applies when there is no invoice.
- The number is interpolated only inside the `invoiceId !== null` branch, and `html` escapes it (`src/web/html.ts`, read in this stage).
- No dead code, no unrelated change. `package.json` and the lock file are unchanged.

## Findings

No defects found. The simplify fixes are committed.

Open, not blocking: the AI reviewer's decision `d-link-text` asks whether the link should show only the number or "Invoice" plus the number. This is for the requester to decide. The code shows "Invoice INV-…", as the spec assumes.
