# Plan: agreed price on the invoice (issue-38)

Spec: `zforge-evidence/issue-38/spec.md`. Tier: medium. Pull request 65, branch `zforge/issue-38`.

Project commands used by this plan (from `zforge.yaml`): `bash scripts/test.sh` (type check, `npm test`, invoice service pytest), `npm run build`, `bash scripts/install.sh`. Nothing else is run. The tests read the database address from the environment (`ZFORGE_DB_HOST`, `ZFORGE_DB_PORT`, `ZFORGE_DB_URL`); no value is written into the code.

## Precondition: migration 009 (#64)

Migration 010 is numbered after 009, which PR #64 owns. `db/migrations/` currently has 001 to 008 only. Task 2 must not start until `db/migrations/009_*.sql` exists on the default branch. If it is still missing when the build reaches Task 2, the build stops and comments on the PR. Tasks 0 and 1 do not depend on it.

## Task 0: golden copies of today's invoices (before any code change)

Criteria 7, 8 and 11 compare the invoice page and the printable invoice with their output from before this change. The goldens are never written or corrected by hand.

- Files (new, committed in this task):
  - `test/fixtures/invoice-page.golden.html`: only the table of lines (the `<tbody>` element) of the invoice page for a fixed order built in `test/invoices.test.ts`. The fixed order has two plain lines (no price-list line), product from `newProduct` with `priceCents: 1250`. The page's menu and styles (`src/web/layout.ts`) are not part of the golden, so a new menu link does not break it. Before this change an older line and a plain line give the same HTML, so this one file also serves criterion 11; no second page golden is made.
  - `invoice-service/golden/plain-order.html`: `render_invoice(...)` output for a fixed request with plain lines and no `agreed_price` keys, produced by the Python renderer (criterion 8).
- How the goldens are made (not by a one-off command, because only the listed commands may run):
  1. Add temporary lines to the two existing test files: in `test/invoices.test.ts`, a line that writes the fixed order's `<tbody>` to `test/fixtures/invoice-page.golden.html`; in `invoice-service/test_server.py`, a line that writes the `render_invoice` output of the fixed request to `invoice-service/golden/plain-order.html`.
  2. Run `bash scripts/test.sh` on the unchanged code. Expected: passes.
  3. Take the temporary lines out again.
  4. Run `bash scripts/test.sh` once more. Expected: passes, now comparing against the committed golden files.
  5. Commit the golden files and the comparison tests only.
- Tests (kept in the final state): `test/invoices.test.ts` compares the `<tbody>` with `invoice-page.golden.html`; `invoice-service/test_server.py` compares the renderer output with `plain-order.html`. If a golden file is missing, its test fails; it does not write the file.
- Note: a line added through the current code has no agreed facts in the new schema, so these fixtures do not contain a price-list line.
- Command: `bash scripts/test.sh`. Expected: passes.
- Commit message: `Add golden copies of invoice pages before agreed prices`.

## Task 1: migration test (red)

- File: `test/agreed-prices-migration.test.ts` (new). Follow the pattern of `test/returns-migration.test.ts`.
- Checks: after migrations run, `order_lines` has `agreed_price boolean NOT NULL DEFAULT false` and `normal_price_cents integer` (nullable); the check constraint `order_lines_agreed_has_normal` exists. A line inserted without the two new columns (the way a row written before 010 looks after the ALTER backfills the default) reads back `agreed_price` false and `normal_price_cents` NULL. Inserting `agreed_price = true` with a NULL `normal_price_cents` is refused by the database.
- Command: `bash scripts/test.sh`. Expected: fails (the migration does not exist yet). This red step is not committed on its own: the test file is committed together with Task 2, so the tree stays green at every commit.
- Commit message: none of its own (see Task 2).

## Task 2: migration 010 (green)

- File: `db/migrations/010_agreed_prices.sql` (new). Content as in the spec's Design section: `ALTER TABLE order_lines ADD COLUMN agreed_price boolean NOT NULL DEFAULT false, ADD COLUMN normal_price_cents integer, ADD CONSTRAINT order_lines_agreed_has_normal CHECK (NOT agreed_price OR normal_price_cents IS NOT NULL);`. Forward only; no down step (as in 008).
- Check the runner in `src/db/migrate.ts` picks up the file by its name and does not need a list change.
- Precondition: 009 is present (see above).
- Command: `bash scripts/test.sh`. Expected: passes, including the test file from Task 1.
- Commit message: `Add migration 010 for agreed prices on order lines` (one commit with the Task 1 test file).

## Task 3: order-line tests (red)

- File: `test/order-line-prices.test.ts` (extend). Cases:
  - Customer with a price list that has the product: the line's `unitPriceCents` is the list price, `agreedPrice` true, `normalPriceCents` equals the product's `price_cents` at that time (criterion 1).
  - List price equal to the normal price: still `agreedPrice` true (criterion 1).
  - Customer with no price list, and a product not on the list: `agreedPrice` false, `normalPriceCents` null (criterion 2).
  - After changing the product's `price_cents` and a `price_list_prices` row, reading the existing line gives the same three values as before (criterion 4).
- Command: `bash scripts/test.sh`. Expected: fails. This red step is not committed on its own: the test file is committed together with Task 4.
- Commit message: none of its own (see Task 4).

## Task 4: store the facts when a line is added (green)

- File: `src/orders/store.ts`.
  - `OrderLine` gets `agreedPrice: boolean` and `normalPriceCents: number | null`.
  - `addLine`: the INSERT selects `lp.price_cents IS NOT NULL` as `agreed_price` and `CASE WHEN lp.price_cents IS NOT NULL THEN p.price_cents END` as `normal_price_cents`. The `COALESCE` for the unit price is unchanged. Keep the single statement.
  - `listLines`: select `l.agreed_price AS "agreedPrice"` and `l.normal_price_cents AS "normalPriceCents"`.
  - `listLinesOf` and `listOrderExport` stay as they are: they feed totals only, and their `PricedLine` type does not change.
  - The invoice path reads its lines through `getOrder` (`createInvoice`, `printableInvoice` in `src/invoices/store.ts`), which calls `listLines`. So `serviceRequest` gets the new fields from `order.lines`, and no other read is on that path.
  - Typing: `OrderLine` objects are built by `listLines` and also by the fixed order in `test/invoices.test.ts` (Task 0). That fixed order gets `agreedPrice: false` and `normalPriceCents: null` on each line; the golden file stays as it is. The type check in `scripts/test.sh` covers `test` and catches any other place that builds an `OrderLine`.
- Do not change `src/returns/store.ts` or the order CSV or payment code (spec non-goals).
- Command: `bash scripts/test.sh`. Expected: passes, including the test file from Task 3.
- Commit message: `Store the agreed price and normal price on order lines` (one commit with the Task 3 test file).

## Task 5: invoice-service tests (red)

- File: `invoice-service/test_server.py` (extend).
  - A line with `agreed_price` true and `normal_price_cents` 1250 renders `Agreed price, normal price 12.50` in the product cell (criterion 5 and 6 for the printable invoice).
  - A request without `agreed_price` or `normal_price_cents` renders byte-for-byte as before (criterion 10; compare with the golden from Task 0).
  - A non-boolean `agreed_price` (for example `"yes"` or `1`) is refused: 400, `invalid_input` (criterion 10).
  - `agreed_price` true with `normal_price_cents` missing or null: 400, `invalid_input` (criterion 10).
  - A `normal_price_cents` that is a boolean, a string, a float (for example `12.5`), or negative: 400, `invalid_input`.
- Command: `bash scripts/test.sh`. Expected: fails. This red step is not committed on its own: the test file is committed together with Task 6.
- Commit message: none of its own (see Task 6).

## Task 6: invoice service accepts and renders the facts (green)

- File: `invoice-service/server.py` `read_invoice`: each line gets `agreed_price` (default false, must be a `bool`) and `normal_price_cents` (default None; when present and not None, must be an int that is not a bool and is zero or more). When `agreed_price` is true and `normal_price_cents` is None, raise `BadRequest` (400 `invalid_input`). Requests without these keys are read as before.
- File: `invoice-service/render.py` `render_invoice`: for an agreed line, the product cell is `escape(description)` followed by a line break and `escape("Agreed price, normal price " + amount(normal_price_cents))`. Build the product cell separately and use `cells(values[1:], numbers_from=0)` for the five numeric cells, so `cells()` is unchanged. Non-agreed lines produce exactly the same output as before.
- Command: `bash scripts/test.sh`. Expected: passes, including the tests from Task 5 and the golden comparison from Task 0.
- Commit message: `Render the agreed-price label on the printable invoice` (one commit with the Task 5 test file).

## Task 7: TypeScript sends the facts (red, then green)

- Test helper: `test/helpers/invoice-service.ts` gets a new function `startRecordingService()`. It starts the real invoice service (`startInvoiceService()`), puts a small HTTP server in front of it that forwards each request unchanged and returns the real service's answer, and keeps the parsed JSON body of every request in a list it returns with the service. Because the real service computes the totals, the app's `totals_differ` check still passes. `startFixedService` is not used here, because it discards the request body.
- Red: in `test/invoices.test.ts`, a test that uses `startRecordingService()` in place of the service, makes an order with one agreed line and one plain line, and checks that the recorded request's lines carry `agreed_price` and `normal_price_cents` (true and the list-price-time normal price for the agreed line; false and null for the plain line). Run `bash scripts/test.sh`; expected: fails.
- Green: `src/invoices/service.ts` `InvoiceRequest.lines` gets `agreed_price: boolean` and `normal_price_cents: number | null`. `src/invoices/store.ts` `serviceRequest` maps `line.agreedPrice` and `line.normalPriceCents`. Run `bash scripts/test.sh`; expected: passes.
- Commit message: `Send the agreed-price facts to the invoice service`.

## Task 8: invoice page label (red, then green)

- Red, in `test/invoices.test.ts`:
  - the invoice page for an order with an agreed line shows `Agreed price, normal price 12.50` in the product cell; a non-agreed line shows nothing extra;
  - the `<tbody>` of the Task 0 fixed order equals `test/fixtures/invoice-page.golden.html` (criterion 7);
  - criterion 11 on the page: an order whose line predates 010 (made as in Task 9) has a `<tbody>` equal to the same golden, because its unit price equals the product's price and the line carries no label.
  Expected: fails on the label assertion.
- Green: `src/invoices/pages.ts` `invoicePage`: for an agreed line the product cell adds a line break and `Agreed price, normal price ${formatCents(line.normalPriceCents)}`. `formatCents` in `src/shared/text.ts` returns `12.50` for 1250 with no currency sign, so the text is exactly `Agreed price, normal price 12.50`. Unit price and Net cells are unchanged.
- Command: `bash scripts/test.sh`. Expected: passes.
- Commit message: `Mark agreed prices on the invoice page`.

## Task 9: printable invoice end to end (green check)

- Older line, as used here and in Task 8: create a draft order with `newOrder(app)`, insert one `order_lines` row with `app.db.pool.query` and the columns `addLine` writes, with `unit_price_cents` set to a customer's list price equal to the product's `price_cents` and the two new columns left out so the defaults apply (`agreed_price` false, `normal_price_cents` NULL). Then place the order and invoice it through the existing API. The list price equals the product price so the line's HTML matches the Task 0 golden.
- In `test/invoices.test.ts`, following the existing printable-invoice test there (it goes through the same `printableInvoice` path):
  - the printable invoice of an order with one agreed line contains `Agreed price, normal price 12.50`;
  - the printable invoice of the older-line order contains no `Agreed price` text (criterion 11, printable side), and contains the line row that appears in `test/fixtures/invoice-page.golden.html`'s `<tbody>` for that line.
- The byte-for-byte comparison of the whole printable invoice (criterion 8) is made by the Python renderer test in Tasks 5 and 6 against `invoice-service/golden/plain-order.html`; the printable invoice from the app carries a number and date that a golden cannot fix, so it is not compared as a whole here.
- Command: `bash scripts/test.sh`. Expected: passes.
- Commit message: `Test the printable invoice for agreed and older lines`.

## Task 10: documentation

- `docs/api.md`: under "Orders", name `agreedPrice` (boolean) and `normalPriceCents` (number or null) on order lines. Under "Invoices", say that an agreed line shows the second line `Agreed price, normal price {amount}` in the product cell.
- `README.md`: one line under "How it works": an invoice marks lines priced from a customer's price list.
- No failing test is written first for this task: it changes documentation only. It is checked by reading the diff against the spec's Design section and by the full check in Task 11.
- Commit message: `Document the agreed-price label and order-line fields`.

## Task 11: full check

- Command: `npm run build`. Expected: passes.
- Command: `bash scripts/test.sh`. Expected: passes, including the existing invoice totals tests unchanged (criterion 9).
- The formatter zforge runs on the change's files is not a plan step.
- No commit beyond the ones above.

## Acceptance criteria map

- 1: Task 3, Task 4
- 2: Task 3, Task 4
- 3: Task 1, Task 2
- 4: Task 3
- 5: Task 8
- 6: Task 5, Task 6, Task 7, Task 9
- 7: Task 0, Task 8
- 8: Task 0, Task 5, Task 6
- 9: Task 11 (existing invoice tests)
- 10: Task 5, Task 6, Task 7
- 11: Task 8, Task 9

## Risks carried from the spec

- Migration 010 must not run before #64 merges (Precondition).
- The ALTER takes a lock for its whole run; the column default is constant, so there is no table rewrite. Rollback is forward only: the columns stay and the code that reads them is reverted.
- Lines added after #61 and before 010 with a price-list price carry no marker and are never labelled (criterion 11).
