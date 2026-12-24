# Review of issue-7 (customer page), verify stage

Reviewed: the change is three files (`src/customers/routes.ts`, `src/orders/store.ts`, `test/customer-page.test.ts`). `git diff c2495de HEAD -- src test` is empty, so the code is the same as the commit an earlier review pass covered (c2495de), and that pass is the review result cited below. Checked against `zforge-evidence/issue-7/spec.md`.

## Spec compliance

- AC1 to AC10: each has a test in `test/customer-page.test.ts`. The workflow's `test-output.txt` shows 12 files and 115 tests passing. This run also ran `bash scripts/test.sh` (typecheck, 115 vitest tests, 20 pytest tests), all passed.
- AC11 (existing behaviour unchanged): the existing suite passes. The customers list only gains a link around the name, and its address now comes from a shared helper with the same output.
- AC12 and AC13: `bash scripts/test.sh` and `npm run build` both passed in this run.

## Review (code review): earlier pass, no findings

The earlier `/code-review` pass at c2495de reported an empty list: no correctness defects. It was not re-run in this run; the code has not changed since c2495de.

## Cleanup (simplify): findings and how each was resolved

Four reviewers looked at reuse, simplification, efficiency and altitude. Fixed in commit `b1879c8`, and partly reverted in `c2495de`:

1. Skipped: `day` (date to `YYYY-MM-DD`) is defined in `src/customers/routes.ts` and `src/orders/pages.ts`. Sharing it would mean editing the order page module, which the spec excludes. Commit `c2495de` reverts the first attempt, so `src/orders/pages.ts` is back to main.
2. Fixed: the address join was written twice in `src/customers/routes.ts`. It is now one module-level `addressOf(customer)` used by the customers list and the customer page.
3. Fixed: the test "keeps placed orders of other customers out of the page" repeated the place-an-order steps. It now calls `placedOrder(app, product.id)`, and the unused `newOrder` import is removed.
4. Fixed: the customer lookup and the order list on `GET /customers/:id` run together with `Promise.all`. On the 404 path the order query runs too and its result is discarded; this is cheap.
5. Skipped: a new index on `orders (customer_id, created_at DESC, id DESC)`. It would need a migration, and the spec says "no schema change and no migration". Follow-up for a later change if order volume grows.
6. Skipped: the inline `.toISOString().slice(0, 10)` in `src/invoices/*` and `src/orders/delivery.ts`. Pre-existing code outside this change.
7. Skipped: the test helper `placedOrder` for the "shows an order of the customer" test, which needs its own customer. Accepting the four duplicated lines.
8. Skipped: the three-line query wrapping in `listOrdersOfCustomer` (style only).

## AI reviewer findings (`ai-review.json`, round 1)

- Decision d-3, personal data on the unauthenticated customer page by sequential id: accepted by the reviewer (`ai-review-decisions.json`). The order desk has no login today and the ticket does not change that. Resolved by that decision; no code change.
- Decision d-1, show cancelled orders on the customer page: the reviewer kept all statuses, as the spec writes it. Resolved by that decision; no code change.
- Decision d-2, non-numeric id gives 404 or 400: the reviewer kept 404, as the spec writes it. Resolved by that decision; no code change.
- High, `e2e-app-start`, the app did not start: the review run's copy failed with `Cannot find module .../review-app/dist/server.js`. Checked in this run: `tsconfig.build.json` writes `dist` from `src` (rootDir `src`), `src/server.ts` exists, and `scripts/start.sh` runs `npm run build` before `node dist/server.js`, so the repo's start path is consistent. Why the review run's copy lacked the file was not determined. Open: no end-to-end results exist, and no browser check was done.

## Open

- Open, not blocking: the test named "shows an order of the customer with its status and delivery date" asserts the status only, not the delivery date. Recorded as a nit; no code change at verify.
- Open: the `e2e-app-start` item above (review run could not start the app; no end-to-end check exists).
- Item 5 (index) is a follow-up, not a defect in this change.

## Not run in this run

- `/security-review` was denied in this run (permission mode). The security review was done manually; see `security.md`.
- `/code-review` and `/simplify` were not re-run in this run; the results above are from the earlier pass on c2495de, and the code has not changed since.
