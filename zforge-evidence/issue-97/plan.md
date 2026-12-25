# Plan: add a delivery note to an order (issue-97)

Tier: medium. Spec: `zforge-evidence/issue-97/spec.md`. Tasks: 6.

Commands used by the tasks (from `zforge.yaml`):
- test: `bash scripts/test.sh` (type check, `npm test`, invoice service tests). Expected: "passes".
- build: `npm run build`. Expected: "passes".
- install: `bash scripts/install.sh` (run once before the first task if dependencies are missing).

The tests read the database connection from the environment variables `ZFORGE_DB_HOST`, `ZFORGE_DB_PORT` and `ZFORGE_DB_URL`. No task starts a service or hard-codes these values.

Acceptance criteria map to tasks:
- AC1 (form and `POST /api/orders` take an optional `deliveryNote` of at most 200 characters): tasks 2, 4, 5.
- AC2 (API has `deliveryNote` or `null`; page shows "Delivery note"): tasks 3, 4, 5.
- AC3 (orders created before the change have `null`): tasks 1, 3.

Each task leaves the tree green: its test is written first, it fails, the implementation makes it pass, and the test command passes before the commit.

---

## Task 1: migration 017 adds the nullable column

Files:
- Create: `db/migrations/017_delivery_note.sql`
- Create: `test/delivery-note-migration.test.ts`

- [ ] Step 1: write the failing test in `test/delivery-note-migration.test.ts`, in the style of `test/order-warehouse-migration.test.ts` (copy its `copyUpTo` helper and its `beforeEach`/`afterEach` setup). Use `copyUpTo(16)` and `migrate` to bring the database to the current state. Insert the fixture the same way as the `seedOrders` helper there: one customer row (name 'Ada', email 'ada@example.test', address, city, postcode, country), then one placed order for that customer. Then `copyUpTo(17)` and `migrate`. Expect the result `['017_delivery_note.sql']`. Expect `information_schema.columns` to contain `delivery_note` on `orders`. Expect the existing order's `delivery_note` to be `null`. Expect an insert of a 201-character value to be refused by the database (`rejects.toThrow()`), and a 200-character value to be accepted.
- Run: `bash scripts/test.sh`. Expected: the new test fails (no column, no migration file).
- [ ] Step 2: create `db/migrations/017_delivery_note.sql`: `ALTER TABLE orders ADD COLUMN delivery_note text CHECK (char_length(delivery_note) <= 200);`. No backfill; existing rows stay `NULL`.
- Run: `bash scripts/test.sh`. Expected: "passes".
- [ ] Step 3: commit: `Add delivery_note column to orders (migration 017)`.

## Task 2: input reads the optional delivery note

Files:
- Modify: `src/orders/input.ts` (`readNewOrder`)
- Modify: `test/orders.test.ts` (add cases; find the existing create-order cases and follow their style)

- [ ] Step 1: write failing tests in `test/orders.test.ts`: a `deliveryNote` of 201 characters after trimming is refused with the same validation error the other fields give; a value of 200 characters is accepted; padding spaces are not counted; an empty or missing value is read as `null`.
- Run: `bash scripts/test.sh`. Expected: the new cases fail.
- [ ] Step 2: in `readNewOrder`, add `deliveryNote: readText(fields, 'deliveryNote', 'Delivery note', { max: 200, optional: true }) || null`. `readText` trims first and returns `''` for an empty or missing value, so `|| null` maps it to `null`.
- Run: `bash scripts/test.sh`. Expected: "passes".
- [ ] Step 3: commit: `Read optional deliveryNote in readNewOrder`.

## Task 3: store saves the note and returns it from getOrder

Files:
- Modify: `src/orders/store.ts` (`createOrder`, `getOrder`, the `Order` type)
- Modify: `test/orders.test.ts`
- Modify: `test/emails.test.ts` (its complete `const ORDER: Order = { ... }` fixture gains `deliveryNote: null`, so the type check still passes once `Order` has the required field)

- [ ] Step 1: write failing tests: `createOrder(pool, customerId, note, deliveryNote)` stores the value, and `getOrder` returns `deliveryNote` with the stored text. An order created without a delivery note (the existing call with three arguments) returns `deliveryNote: null`. Pre-change orders: insert an order row before migration 017 is applied (the `copyUpTo(16)` state of task 1), run migration 017, then assert that `getOrder` on that order returns `deliveryNote: null`. Task 1 also checks the database value directly. Confirm that `SUMMARY` and the list output do not change: `test/orders.test.ts` "keeps the API list as it was" must still pass.
- Run: `bash scripts/test.sh`. Expected: the new tests fail.
- [ ] Step 2: add `deliveryNote: string | null = null` as the last parameter of `createOrder` and insert it into `delivery_note`. In `getOrder`, select `o.delivery_note AS "deliveryNote"` in its own query for the order row, and add `deliveryNote: string | null` to the `Order` type. Add `deliveryNote: null` to the `ORDER` fixture in `test/emails.test.ts`. Do not change `SUMMARY`.
- Run: `bash scripts/test.sh`. Expected: "passes" (the type check passes with the fixture updated).
- [ ] Step 3: commit: `Store and read the order delivery note`.

## Task 4: API create and read carry deliveryNote

Files:
- Modify: `src/orders/routes.ts` (the create handler at the `readNewOrder` call, around line 27, passes `deliveryNote` to `createOrder`)
- Modify: `test/orders.test.ts`
- Modify: `docs/api.md` (the Orders section)

- [ ] Step 1: write failing API tests: `POST /api/orders` with `deliveryNote` returns it in the order JSON; without it, the order JSON has `deliveryNote: null`; a 201-character value is refused with a validation error; a padded value is saved trimmed. Also add a form-path test: `POST /orders` with the form field `deliveryNote` saves it. Both routes call the same create handler in `src/orders/routes.ts`, so one code path serves both; the form test confirms it.
- Run: `bash scripts/test.sh`. Expected: the new tests fail.
- [ ] Step 2: pass `deliveryNote` from `readNewOrder` into `createOrder` in the create handler, for both the API and the form path. The single-order response already serialises the `Order` object, so `deliveryNote` appears there.
- Run: `bash scripts/test.sh`. Expected: "passes".
- [ ] Step 3: write a failing docs check in `test/orders.test.ts`, in the style of the existing `docs/api.md` checks (they read the `## Orders` section): the Orders section mentions `deliveryNote` and the `POST /api/orders` row mentions it. Run: `bash scripts/test.sh`. Expected: the new check fails.
- [ ] Step 4: update `docs/api.md` in the Orders section: in the paragraph that begins "The calls below return the order", add `deliveryNote` (`null` when there is none) to the list of fields, and say that the list answer (`GET /api/orders`) does not carry it. In the table row for `POST /api/orders`, add `deliveryNote` to the body as optional, at most 200 characters, so the body reads `{ "customerId": 1, "note": "", "deliveryNote": "" }` and the description says `deliveryNote` is optional and at most 200 characters.
- Run: `bash scripts/test.sh`. Expected: "passes" (the docs check now passes).
- [ ] Step 5: commit: `Accept deliveryNote on POST /api/orders and the form, and document it`.

## Task 5: pages show the field and the label

Files:
- Modify: `src/orders/pages.ts` (`newOrderPage` near line 61, `orderPage` near line 255)
- Modify: `test/orders.test.ts` (the page tests go in this file, as the spec's Design section says)

- [ ] Step 1: write failing page tests: the new-order form has a text input named `deliveryNote` with `maxlength="200"`; the order page shows a "Delivery note" entry with the text when the order has one; it shows no entry when `deliveryNote` is `null`; the text is escaped (a value with `<b>` appears as `&lt;b&gt;`).
- Run: `bash scripts/test.sh`. Expected: the new tests fail.
- [ ] Step 2: in `newOrderPage`, add `<label>Delivery note <input name="deliveryNote" maxlength="200"></label>` next to the note field. In `orderPage`, add a `<dt>Delivery note</dt><dd>...</dd>` entry next to the "Note" entry, shown only when `order.deliveryNote` is set. Use the escaping the templates already use.
- Run: `bash scripts/test.sh`. Expected: "passes".
- [ ] Step 3: commit: `Show and take the delivery note on the order pages`.

## Task 6: final verification

Files: none changed unless a check below fails.

- [ ] Step 1: run `npm run build`. Expected: "passes".
- [ ] Step 2: run `bash scripts/test.sh`. Expected: "passes", with the migration, input, store, API and page tests of tasks 1 to 5 included.
- [ ] Step 3: confirm the AC mapping above: the API create and form accept a 200-character note and refuse 201; `deliveryNote` is `null` for orders without one; the page shows "Delivery note". Confirm that the invoice, the list API (`GET /api/orders`) and the CSV export are unchanged. Confirm that `docs/api.md` describes `deliveryNote`.
- [ ] Step 4: no commit is needed unless a fix was made.

## Out of scope (from the spec)

- The invoice does not show the delivery note.
- The note cannot be changed or cleared after creation.
- The `note` field and its 500-character limit are unchanged.
- The orders list API and CSV export keep their current fields.
