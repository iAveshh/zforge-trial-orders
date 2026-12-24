# Review of issue-7 (customer page), verify stage

Reviewed: `git diff origin/main...HEAD` for `src/customers/routes.ts`, `src/orders/store.ts` and `test/customer-page.test.ts`, against `zforge-evidence/issue-7/spec.md`.

## Spec compliance

- AC1 to AC10: each has a test in `test/customer-page.test.ts`. All passed in the workflow's `test-output.txt` (12 files, 115 tests), and again after the cleanup below (`bash scripts/test.sh`: typecheck, 115 vitest tests, 20 pytest tests in invoice-service, all passed).
- AC11 (existing behaviour unchanged): the existing suite passes. The customers list only gains a link around the name, and its address now comes from a shared helper with the same output.
- AC12 and AC13: `bash scripts/test.sh` and `npm run build` both exited 0 after the cleanup.

## Review (code-review, medium): no findings

The `/code-review` skill reported an empty list: no correctness defects. It checked the `:id` parsing, the 404 path, HTML escaping, the query and its ordering, the anchor and the test fixtures.

## Cleanup (simplify): findings and how each was resolved

Four reviewers looked at reuse, simplification, efficiency and altitude. Fixed in commit `b1879c8` (tests and build re-run before the commit), and partly reverted in `c2495de` (tests and build re-run before that commit):

1. Skipped: `day` (date to `YYYY-MM-DD`) is defined in `src/customers/routes.ts` and `src/orders/pages.ts`. Sharing it would mean editing the order page module, which the spec excludes (non-goal: changes to order pages). The first version of the fix did exactly that; commit `c2495de` reverts it, so `src/orders/pages.ts` is back to main. The same expression is also inlined in the invoice code, which predates this change.
2. Fixed: the address join was written twice in `src/customers/routes.ts`. It is now one module-level `addressOf(customer)` used by the customers list and the customer page.
3. Fixed: the test "keeps placed orders of other customers out of the page" repeated the place-an-order steps. It now calls `placedOrder(app, product.id)`, and the unused `newOrder` import is removed. `placedOrder` was already imported but unused.
4. Fixed: the two independent reads on `GET /customers/:id` (customer lookup and order list) now run together with `Promise.all`. On the 404 path the order query runs too and its result is discarded; this is cheap.
5. Skipped: a new index on `orders (customer_id, created_at DESC, id DESC)`. It would need a migration, and the spec says "no schema change and no migration". Follow-up for a later change if order volume grows.
6. Skipped: the inline `.toISOString().slice(0, 10)` in `src/invoices/*` and `src/orders/delivery.ts`. Pre-existing code outside this change.
7. Skipped: the test helper `placedOrder` for the "shows an order of the customer" test, which needs its own customer. Accepting the four duplicated lines.
8. Skipped: the three-line query wrapping in `listOrdersOfCustomer` (style only).

## Open

- No open findings that affect behaviour.
- Item 5 (index) is a follow-up, not a defect in this change.

## Not run

- The `/security-review` skill was denied in this session (permission mode). The security review was done manually; see `security.md`.
