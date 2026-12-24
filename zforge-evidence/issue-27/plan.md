# Plan: returns tables and rules (issue-27, #27)

Tier: medium. Spec: `zforge-evidence/issue-27/spec.md` (approved as it stands).
Commands the plan relies on: `bash scripts/test.sh` (typecheck, then `npm test`, then the Python invoice-service tests) and `npm run build`. Test database: the tests read `ZFORGE_DB_URL` (and the other variables in the environment) through `src/db/url.ts`; nothing is hard-coded.

Existing facts the tasks use (checked in the repository):
- `db/migrations/` holds `001_catalogue.sql`, `002_orders.sql`, `003_invoicing.sql`. The new migration is named `NNN_returns.sql`, where `NNN` is the next free number at build time (Task 1 takes it from the directory listing; it is 004 if nothing else has been added). The runner (`src/db/migrate.ts`) refuses any migration numbered before the newest applied one.
- `orders.status` accepts `draft`, `placed`, `shipped`, `cancelled`. `shipments.shipped_at` is `timestamptz`. `order_lines` has `order_id`, `quantity`, `unit_price_cents`, `tax_rate`.
- `src/pricing/price.ts` exports `lineNetCents` and `lineTaxCents` (both take `{quantity, unitPriceCents, taxRate}`).
- `test/helpers/database.ts` exports `createEmptyDatabase` and `MIGRATIONS`; `test/helpers/require-database.ts` is the setup file.

Function names chosen here:
- `src/returns/rules.ts`: `returnViolations(check: ReturnCheck): Violation[]`, where `ReturnCheck` holds `order: {id, status}`, `shippedAt: Date | null`, `requestedAt: Date`, `lines: {orderLineId, quantity}[]` and `orderLines: {id, orderId, quantity, returnedQuantity}[]` (the order lines named in the request, with the pieces already returned). An empty array means the return is allowed.
- `src/returns/refund.ts`: `lineRefundCents(line: {unitPriceCents, taxRate}, before, requested): number` returns `f(before + requested) - f(before)`, and `returnRefundCents(lines: {orderLineId, unitPriceCents, taxRate, before, requested}[]): number` adds up the requested quantities per order line first, then sums the line refunds. `before` is a property of the order line, so every entry with the same `orderLineId` must carry the same `unitPriceCents`, `taxRate` and `before`; if they differ, `returnRefundCents` throws an `Error` naming the line, rather than picking one. No `state` parameter and no shipping.

## Task 1: migration test, then migration

Files: `test/returns-migration.test.ts` (new), `db/migrations/NNN_returns.sql` (new, `NNN` taken at build time).

0. Look at `db/migrations/` and take the next free number: one more than the highest existing number (004 if only 001 to 003 exist). Use it as `NNN` in the file name. The migration test does not refer to the file name, so it does not change with the number.
1. Write `test/returns-migration.test.ts`. Using `createEmptyDatabase()` and `migrate(db.pool, MIGRATIONS)`:
   - it checks the tables `returns` and `return_lines` exist (query `pg_tables`);
   - it inserts the parent rows with plain SQL (a customer, a product, an order, an order line) so that the valid inserts and the foreign-key checks can be made; a valid `unopened` and a valid `damaged` return are accepted;
   - it inserts a return with `state = 'lost'` and expects SQLSTATE `23514` (check violation) (AC1);
   - it inserts a return line with `quantity = 0` and expects SQLSTATE `23514` (AC2);
   - it inserts a return line whose `return_id` does not exist and expects SQLSTATE `23503` (foreign key to `returns`), and one whose `order_line_id` does not exist and expects `23503` (foreign key to `order_lines`) (AC1: the table references `returns` and `order_lines`).
   Asserting the SQLSTATE codes means a missing table cannot make these tests pass by accident.
   Skip rule: the file uses the existing setup (`require-database.ts`) like the other database tests.
   Run: `bash scripts/test.sh`. Expected: fails, because the returns migration does not exist yet (the table check fails).
2. Write `db/migrations/NNN_returns.sql` with the number from step 0:
   ```sql
   CREATE TABLE returns (
     id serial PRIMARY KEY,
     order_id integer NOT NULL REFERENCES orders,
     state text NOT NULL CHECK (state IN ('unopened', 'damaged')),
     created_at timestamptz NOT NULL DEFAULT now()
   );

   CREATE TABLE return_lines (
     id serial PRIMARY KEY,
     return_id integer NOT NULL REFERENCES returns,
     order_line_id integer NOT NULL REFERENCES order_lines,
     quantity integer NOT NULL CHECK (quantity > 0)
   );

   CREATE INDEX return_lines_order_line_id ON return_lines (order_line_id);
   ```
   Run: `bash scripts/test.sh`. Expected: passes, and the existing migration tests (`test/migrate.test.ts`) still pass.

## Task 2: rules, tests first

Files: `test/returns-rules.test.ts` (new), `src/returns/rules.ts` (new).

1. Write the rule tests in `test/returns-rules.test.ts` (pure, no database), one `it` per rule, each using a valid base return that is accepted:
   - status not `shipped` is refused (`placed`), `shipped` is accepted (AC3);
   - request exactly 30 days after `shippedAt` (UTC ms) is accepted, 30 days plus 1 ms is refused (AC4);
   - request before `shippedAt` is refused; `shippedAt: null` is refused (AC5);
   - quantity `0`, `-1`, `1.5` is refused, `1` accepted (AC6);
   - returned plus requested above `quantity` is refused, equal is accepted (AC7);
   - the same order line named twice: the two quantities added together, plus returned, above `quantity` is refused; equal is accepted (AC8);
   - a line of another order (`orderId` differs from `order.id`) is refused (AC9).
   Run: `bash scripts/test.sh`. Expected: fails, because `src/returns/rules.ts` does not exist yet.
2. Write `src/returns/rules.ts` with `returnViolations`:
   - `order.status !== 'shipped'` → violation;
   - `shippedAt === null` → violation; else if `requestedAt.getTime() < shippedAt.getTime()` or `requestedAt.getTime() - shippedAt.getTime() > 30 * 24 * 60 * 60 * 1000` → violation;
   - each requested quantity must satisfy `Number.isInteger(q) && q > 0`;
   - each requested `orderLineId` must match an entry of `orderLines` whose `orderId === order.id`, else violation;
   - requested quantities are summed per `orderLineId`; the sum plus `returnedQuantity` is compared with `quantity`.
   The function is pure: no database, no clock (the caller passes `requestedAt`).
   Run: `bash scripts/test.sh`. Expected: passes.

## Task 3: refund, tests first

Files: `test/returns-rules.test.ts` (extended), `src/returns/refund.ts` (new).

1. Add the refund tests to `test/returns-rules.test.ts`:
   - unit price 333, tax rate 2000: one piece in two separate returns (before 0 then before 1) gives 400 and 399, total 799 (AC11);
   - several returns of one line, including one that names the line twice: the refunds add up exactly to `lineNetCents + lineTaxCents` of the total pieces (AC12);
   - the same input with `unopened` and `damaged` gives the same refund: the state is not an input, so this is a check that the function signature has no state (AC13);
   - a return holding every piece of the order gives the sum of the line refunds with no `SHIPPING_CENTS` (AC14, `SHIPPING_CENTS` is 750);
   - AC10 (the formula `f(before + requested) - f(before)` with the line's tax) is covered by the 400/399 case.
   Run: `bash scripts/test.sh`. Expected: fails, because `src/returns/refund.ts` does not exist yet.
2. Write `src/returns/refund.ts`. `f(q) = lineNetCents({quantity: q, unitPriceCents, taxRate}) + lineTaxCents({quantity: q, unitPriceCents, taxRate})`. `lineRefundCents` returns `f(before + requested) - f(before)`. `returnRefundCents` groups the input by `orderLineId`, checks that the entries of a group agree on `unitPriceCents`, `taxRate` and `before` (throws otherwise), adds the requested quantities of each group, and sums `lineRefundCents`. It imports `lineNetCents` and `lineTaxCents` from `src/pricing/price.js` and does not use `SHIPPING_CENTS`. Add a test that two entries of one line with different `before` values throw.
   Run: `bash scripts/test.sh`. Expected: passes.

## Task 4: build and whole suite

Run `npm run build` and `bash scripts/test.sh`. Both expected to pass. Confirm `zforge-work/` is not committed (it is git-ignored) and that no file outside `db/migrations/`, `src/returns/`, `test/returns-*.test.ts` changed, apart from the work the workflow does itself.

Merge-time check (the spec's migration risk): before the change is merged, check again that the migration number is still free on the default branch (no other file in `db/migrations/` uses the same number). #40, #52 and #56 also bring migrations; if another one merged first and took the number, the migration takes the next free number before merge, because the runner refuses two files with the same number. This check is recorded in the pull-request description.

## Coverage of the acceptance criteria

| Criterion | Task |
|---|---|
| 1 migration creates tables, state check, FK | 1 |
| 2 quantity zero or less refused by database | 1 |
| 3 status shipped | 2 |
| 4 30-day window inclusive | 2 |
| 5 before shipped_at, no shipment | 2 |
| 6 quantity whole and above zero | 2 |
| 7 returned plus requested vs ordered | 2 |
| 8 duplicate line counted once | 2 |
| 9 other order's line refused | 2 |
| 10 refund formula with tax rounding | 3 |
| 11 333 / 2000 gives 400 and 399 | 3 |
| 12 refunds of a line add up exactly | 3 |
| 13 same refund for unopened and damaged | 3 |
| 14 no shipping in refund | 3 |
| 15 suite and build pass | 4 |

## Notes for the build

- No formatting step: zforge formats the change's files.
- No service is started by hand, and no database URL is written into code or tests.
- Do not edit migrations 001 to 003, `zforge.yaml`, `.claude/**`, `.zforge/**` or `.github/workflows/**`.
