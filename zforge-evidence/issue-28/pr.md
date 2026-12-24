# Returns: API

## Why

The warehouse wants to record returns from its own tool, not by hand. The return tables and return rules already exist (issue-27), but no API call wrote or read a return, nothing put unopened goods back into stock, and nothing reported what a return is worth.

## What changed

- `POST /api/orders/:id/returns` records a return of a shipped order. The body is `{ "state": "unopened" | "damaged", "lines": [ { "lineId", "quantity" } ] }`. It answers 201 with `id`, `orderId`, `state`, `lines` and `refundCents`. The return rules are checked after the order is locked, so two returns of one order take turns. A refused return answers 409 `return_not_allowed` and saves nothing.
- Unopened pieces go back into product stock in the same transaction as the return. Damaged pieces do not change stock.
- `refundCents` is the price and tax of the returned pieces, never the shipping. It is reported only and not stored.
- `GET /api/orders/:id/returns` answers `{ "returns": [ ... ] }`, the returns of the order oldest first by `id`, each with the same fields as the POST answer. Its `refundCents` is recomputed and matches the POST answer.
- `docs/api.md` has a Returns section, the `return_not_allowed` error row, and the two calls in the existing error rows.

## How verified

- `bash scripts/test.sh` (type check, then the test suite) and `npm run build` both pass.
- AC1: `test/returns-api.test.ts` "records a return of one piece and answers 201 with its refund (AC1, AC2)" - passed
- AC2: `test/returns-api.test.ts` "refunds the price and tax of two pieces, never the shipping (AC2)" - passed
- AC3: `test/returns-api.test.ts` "refuses a return of an order that is not shipped, with nothing saved", "refuses a return of a shipped status that has no shipment", "refuses a line of another order", "refuses more pieces than shipped in a second return, and keeps the first", "refuses an empty list of lines", "refuses a zero quantity", "refuses a request made before the order shipped" and "refuses a request more than 30 days after shipping" - passed
- AC4: `test/returns-input.test.ts` "return body check" (each refused body answers 400 `invalid_input`) and `test/returns-api.test.ts` "answers 404 for an unknown order, 403 for a foreign origin and 400 for an array body" - passed
- AC5: `test/returns-api.test.ts` "answers 404 for a return of an unknown order (AC5)" and "answers 404 for an unknown order and an empty list for an order with no returns" - passed
- AC6: `test/returns-api.test.ts` "puts unopened pieces back into stock, and leaves it alone for damaged ones (AC6, AC7)" and "puts back each product of an unopened return by its pieces" - passed
- AC7: `test/returns-api.test.ts` "keeps the stock of a damaged return as it was (AC7)" - passed
- AC8: `test/returns-api.test.ts` "lets only one of two simultaneous returns take the last pieces, and stocks it once (AC8)" - passed
- AC9: `test/returns-api.test.ts` "lists the returns oldest first, with the refunds the POST answers gave" and "keeps each refund when a later return has the earlier created_at (AC9)" - passed
- AC10: `docs/api.md` Returns section and error table, checked by reading - passed
- AC11: `bash scripts/test.sh` passes (see above) - passed
- Review: `review.md` (read of the diff, no findings, no code change in this stage). Security review: `security.md` (no defect; the unauthenticated POST is an accepted risk, see below). Independent reviewer checkpoint `pre-done`: CONCERNS, not blocking (evidence housekeeping only).
- Not verified: the 30-day window near its limit under server clock skew; a live run against the running app and database (only the automated tests were run); concurrency beyond the one test that starts two requests at once.

## Risk and rollback

- Stock: a return with `unopened` raises product stock through a new public call. A wrong piece count or a missing lock would make stock disagree with shipments. The rule check runs after the order lock, and the stock change shares the transaction with the return.
- Access: the new POST has no authentication, the same as the existing API calls. Anyone who can reach the API can record a return and, for unopened goods, raise stock. This follows the spec's non-goals and is for the reviewer to accept.
- Refund: reported only. The payback ticket will depend on it, so a wrong value would mislead it.
- Clock: the 30-day window uses the server clock.
- Rollback: revert the commit. The `returns` and `return_lines` tables already exist (issue-27). Rows written by this API can be removed by hand, and stock changes reversed from those rows. Nothing else reads these tables yet.

## Out of scope

Paying money back, the refund record and any card call; a returns page in the web interface; editing, cancelling or deleting a return; exchanges, partial shipments and returns of shipping charges; authentication or per-user access; changes to the return rules or to the issue-27 migration.
