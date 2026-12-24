# Review of issue-52 (order e-mail outbox)

Reviewed: `git diff origin/main...HEAD` (src, db, docs, test) against `zforge-evidence/issue-52/spec.md`.

## Spec compliance

- AC1 (placed e-mail saved, one row, customer address, waiting): met. `placeOrder` calls `insertEmail` inside the `inTransaction` callback. Test: `saves one waiting e-mail to the customer in the place transaction`.
- AC2 (shipped e-mail with carrier and tracking code): met. Test: `saves one waiting e-mail with the carrier and tracking code when an order ships`.
- AC3 (one transaction): met. `shipOrder` inserts the e-mail after the shipment row and the status update. Tests: `saves no shipped e-mail when there is not enough stock to ship`, `rolls back the placing when the e-mail cannot be saved`, `rolls back the shipping, the stock and the shipment when the e-mail cannot be saved`.
- AC4 (cancel and add line save nothing): met. Tests: `saves no e-mail when a placed order is cancelled`, `saves no e-mail when a line is added to a draft`.
- AC5 to AC7 (GET /api/emails, keys, newest first): met. Test: `returns the e-mails newest first, with exactly the documented keys`.
- AC8 (empty list): met. Test: `returns an empty list before any order is placed`.
- Migration 004 creates the table with the `status` check as specified. Test: `stores a new e-mail as waiting and refuses any other status`.

## Correctness and quality

- The e-mail insert reads the address from `customers.email` in the same statement; a missing order yields `notFound`, which rolls back the transaction.
- `shipOrder` uses `order.shipment!`. The non-null assertion is safe because `getOrder` reads the shipment just inserted in the same transaction. Nit only, no change made.
- Each store function is covered by a test; no dead code found; no unrelated changes in the diff (only the issue-52 files and the zforge evidence folder).
- Edge cases covered: insufficient stock, forced insert failure, empty list, newest-first order.

## Findings

No blocking findings.

- Nit (open, not fixed): `order.shipment!` non-null assertion in `src/orders/store.ts`. Left as is; the assertion is safe as explained above.

Result: no fixes were needed, so nothing was committed in this stage.
