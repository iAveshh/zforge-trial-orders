# Plan: Returns API (issue-28, #28)

Tier: medium. Tasks: 7. Spec: `zforge-evidence/issue-28/spec.md` (approved for this plan, including the revision: list by `id`, refund not stored, no damaged-stock record).

Test command for every task: `bash scripts/test.sh` (typecheck, then the test suite). Build command, last task: `npm run build`, expected "passes". The local-service variables (`ZFORGE_DB_HOST`, `ZFORGE_DB_PORT`, `ZFORGE_DB_URL`) are read from the environment by the existing test helpers; nothing here starts or configures a service.

Conventions taken from the code: `inTransaction` and `lockOrder` from `src/orders/store.ts` and `src/db/pool.ts`; `conflict`, `invalid`, `notFound` from `src/http/errors.ts`; `readWhole` and `MAX_ID` from `src/http/input.ts`; test helpers `startApp`, `newProduct`, `newOrder`, `placedOrder`, `stockOf`, `SHIPMENT` from `test/helpers/app.ts` and `test/helpers/orders.ts`.

## Task 1: Body check for a return

Covers: acceptance criteria 4 (400 cases) and the id/quantity part of 3 (criterion 3 is kept by sending zero and negative values through to the rules).

- Failing test first: `test/returns-input.test.ts`. Cases: a JSON array body, a body without `state`, `state` = `"refund"`, `lines` not an array, a line that is not an object, `lineId` = `1.5`, `lineId` = `MAX_ID + 1`, `quantity` = `"2"`, `quantity` = `MAX_ID + 1`. Each must throw an `AppError` with status 400 and code `invalid_input`. Also: `quantity` = `0` and `-1` and `lineId` = `0` must NOT throw (the rules refuse them with 409).
- Run: `bash scripts/test.sh`. Expected: the new tests fail (module missing).
- Implement `src/returns/input.ts`: `readReturn(fields: Fields): { state: 'unopened' | 'damaged'; lines: { lineId: number; quantity: number }[] }`. Check `fields` is a plain object (not an array); `state` is the text `unopened` or `damaged`; `lines` is an array; each entry is a plain object; `lineId` via `readWhole(entry, 'lineId', 'lineId', { max: MAX_ID })`; `quantity` via `readWhole(entry, 'quantity', 'quantity', { max: MAX_ID })`. The max on `quantity` keeps an out-of-range value a 400 instead of a database error (the column is `integer`). No minimum, so zero and negative values reach the rules.
- Run: `bash scripts/test.sh`. Expected: passes.
- Commit message: `Check the body of a return request`.

## Task 2: Record a return with the rules and the lock

Covers: criteria 1 (the record), 2 (refund value), 3 (refusal, nothing saved), 8 (concurrency).

- Failing test first: in `test/returns-api.test.ts` (new file), using `startApp`: create a product, an order with one line of quantity 3 via `placedOrder`, ship it with `POST /api/orders/:id/ship` and `SHIPMENT`. Then `POST /api/orders/:id/returns` with `{ state: 'damaged', lines: [{ lineId, quantity: 1 }] }`. Expected 201 with `id`, `orderId`, `state`, `lines` (as sent), and `refundCents` equal to the price plus tax of one piece, computed in the test from `GET /api/orders/:id` (`unit_price_cents`, `tax_rate` of the line). Add a second case with two pieces and a non-zero tax rate, and check that the shipping charge (`SHIPPING_CENTS` in `src/pricing/price.ts`) is not in `refundCents`. Add refusals: an unshipped order, an order with no shipment, a line of another order, a second return that exceeds the shipped quantity, an empty `lines` array, a zero quantity. Add time refusals with a backdated `shipments.shipped_at` set by a direct SQL UPDATE: a request before shipping (set `shipped_at` into the future) and a request more than 30 days after shipping (set `shipped_at` 31 days back). Each refusal must answer 409 with code `return_not_allowed`, and `GET /api/orders/:id` must show no change. Run: `bash scripts/test.sh`. Expected: fails (no route). The Task 2 tests are expected to stay red until Task 3 adds the route; the typecheck is the only check of Task 2 on its own.
- Implement `src/returns/store.ts`, exporting `recordReturn(pool, orderId, state, lines)`:
  - `inTransaction(pool, ...)`; first `lockOrder(client, orderId)` for the status.
  - Read the shipment time from `shipments.shipped_at` for the order.
  - Read the order lines named in the request, with `unit_price_cents` and `tax_rate` from `order_lines` (not `products`), and `quantity` of the line.
  - Read the pieces already returned per line: `SELECT rl.order_line_id, sum(rl.quantity)::int AS "returnedQuantity" FROM return_lines rl JOIN returns r ON r.id = rl.return_id WHERE r.order_id = $1 GROUP BY rl.order_line_id` (the `::int` cast, because node-pg returns `bigint` as a string).
  - Call `returnViolations` from `src/returns/rules.ts` with `requestedAt = new Date()`. If any violation, throw `conflict('return_not_allowed', messages.join(' '))`.
  - Insert the `returns` row (the id is given here, while locked) and one `return_lines` row per requested line.
  - The stock change is NOT in this task; it is added in Task 4 (red first). This task changes no product stock.
  - Compute the refund with `returnRefundCents` from `src/returns/refund.ts`: `before` = pieces already returned for the line, `requested` = pieces of this return. Not stored.
  - Return the answer object: `id`, `orderId`, `state`, `lines` (`lineId`, `quantity` as sent), `refundCents`.
- Do not add `listReturns` in this task; it is added in Task 5.
- Run: `bash scripts/test.sh`. Expected of this task alone: the typecheck passes; the route tests stay red until Task 3 adds the route.
- Commit message: `Record returns after the return rules pass`.

## Task 3: Routes for the return call

Covers: criterion 1 (201 answer), criterion 5 (404 for an unknown order on POST).

- Failing test first: add to `test/returns-api.test.ts`: `POST /api/orders/999999/returns` answers 404 `not_found`; a POST with a foreign `Origin` header answers 403 `foreign_origin`; a POST with a body that is a JSON array answers 400 `invalid_input`. Run: `bash scripts/test.sh`. Expected: fails.
- Implement `src/returns/routes.ts` exporting `returnRoutes: Route[]` with `POST /api/orders/:id/returns` (status 201, `json: await recordReturn(...)` after `readReturn(fields)`). The GET route is added in Task 5. Register `...returnRoutes` in `src/app.ts` right after `...orderRoutes`.
- Run: `bash scripts/test.sh`. Expected: passes, including the Task 2 tests.
- Commit message: `Add the return route for orders`.

## Task 4: Stock on unopened and damaged returns

Covers: criteria 6, 7 and 8.

- Failing test first: in `test/returns-api.test.ts`: create a shipped order of product P (quantity 3), `stockOf` before. Return 2 pieces `unopened`: expect `stockOf` = before + 2 in the same test right after the 201. Return 1 piece `damaged` on another order: expect stock unchanged. Concurrency: shipped order with one line of quantity 2; send two `POST .../returns` of quantity 2 each at the same time (`Promise.all`); expect exactly one 201 and one 409 `return_not_allowed`, and the sum of `return_lines` for the line is 2 (query through the test database helper or via `GET /api/orders/:id`, not by reading `.zforge`). Run: `bash scripts/test.sh`. Expected: fails before the stock code is complete.
- Implement in `recordReturn` (`src/returns/store.ts`): when `state` is `unopened`, sum the returned pieces per product (product of each order line), and for each product in product-id order run `UPDATE products SET stock = stock + $2 WHERE id = $1`, inside the same transaction as the return insert. A damaged return changes no stock.
- Run: `bash scripts/test.sh`. Expected: the new stock tests fail before this change and pass after it.
- Commit message: `Put unopened returned goods back into stock`.

## Task 5: List the returns of an order

Covers: criterion 5 (404 on GET), criterion 9 (list, order by `id`, recomputed refund equal to POST answer, empty list).

- Failing test first: in `test/returns-api.test.ts`: `GET /api/orders/:id/returns` for an order with no returns answers 200 `{ "returns": [] }`; for an unknown order answers 404 `not_found`; after two returns the list holds both in `id` order with the same fields as the POST answers and `refundCents` equal to each POST answer. Then the ordering test: after two POSTs, run a direct SQL UPDATE that sets the `created_at` of the return with the higher `id` to an earlier time than the other one (use the test database URL from the environment through the existing test helper), then GET; each `refundCents` in the list still equals its POST answer. Run: `bash scripts/test.sh`. Expected: fails (no route).
- Implement in `src/returns/store.ts`: `listReturns(pool, orderId)`: call `getOrder(pool, orderId)` first (throws `notFound('Order')`), then read the returns of the order `ORDER BY id` with their lines (`lineId`, `quantity`), and recompute `refundCents`: replay the returns in `id` order, giving each line `before` = pieces of the same order line in the earlier returns. Do not order by `created_at`.
- Add the GET route to `src/returns/routes.ts`: `{ returns: await listReturns(pool, id) }` with status 200.
- Run: `bash scripts/test.sh`. Expected: passes.
- Commit message: `List the returns of an order`.

## Task 6: Document the calls

Covers: criterion 10.

- Failing check first: search `docs/api.md` (Grep tool) for `return_not_allowed` and for a `## Returns` heading. Expected: no match for either. The test suite has no docs check, so the checks are these Grep searches after the edit: `return_not_allowed` must match in `docs/api.md`, and `## Returns` must match once.
- Implement: a "Returns" section after "Orders" in `docs/api.md` with the POST body (`state`, `lines` with `lineId` and `quantity`), the 201 answer, the GET answer `{ "returns": [...] }`. Add a `return_not_allowed` row (409, `POST /api/orders/:id/returns`) to the error table, add the POST to the `invalid_input`, `not_found`, `too_large`, `foreign_origin` and `internal_error` rows, and the GET to the `not_found` and `internal_error` rows only.
- Run: `bash scripts/test.sh` (expected: passes; no behaviour change) and the Grep checks above (expected: both match).
- Commit message: `Document the return calls`.

## Task 7: Build and full check

Covers: criterion 11 and the build gate.

- Run: `bash scripts/test.sh`. Expected: typecheck and all tests pass, including the invoice service tests.
- Run: `npm run build`. Expected: passes.
- No commit: this task only checks. If a check fails, fix it in the task that owns the failing file and re-run.
