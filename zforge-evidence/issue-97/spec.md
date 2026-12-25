# Add a delivery note to an order (issue-97, #97)

## Problem

The driver needs hints for the delivery, such as where to leave the parcel. The existing order note is for the staff of the client and is not shown to the driver, so there is no place to give the driver such a hint.

## Goals

- An order can carry an optional delivery note for the driver, set when the order is created.
- The delivery note is available in the API as `deliveryNote` on the single-order API response and is shown on the order page under the label "Delivery note".
- Orders created before this change have no delivery note.

## Non-goals

- The invoice: it does not show the delivery note. This is out of scope as the ticket states.
- Changing or clearing the delivery note of an existing order. It is set at creation only.
- The existing `note` field: it keeps its meaning and its 500-character limit.
- The orders list API (`GET /api/orders`) and the orders CSV export: they keep their current fields.
- Customer-side creation of orders: customers still create nothing.

## Design

- Database: a new migration `db/migrations/017_delivery_note.sql` adds a nullable column `delivery_note` of type `text` with a check that its length is at most 200 characters. No backfill: existing rows stay `NULL`.
- Input: `readNewOrder` in `src/orders/input.ts` reads `deliveryNote` with `readText(fields, 'deliveryNote', 'Delivery note', { max: 200, optional: true })`. `readText` trims the value before it measures it, so padding spaces do not count toward the 200 characters. It returns `''` for an empty or missing value, and `readNewOrder` maps `''` to `null`, so an empty value is stored as `NULL`. A value longer than 200 characters is refused with the same validation error the other fields give.
- Store: `createOrder` in `src/orders/store.ts` gets a new optional last parameter `deliveryNote: string | null = null`, so existing callers (for example `src/seed.ts` and the existing tests) keep working unchanged. It inserts the value into `delivery_note`.
- The single-order read: `getOrder` returns `deliveryNote` (the stored text or `null`) through its own query for the order row. `SUMMARY`, which also feeds the list, does not change, so the list keeps its current fields and `test/orders.test.ts` ("keeps the API list as it was") stays valid.
- API: `POST /api/orders` accepts `deliveryNote` and returns it in the order JSON. The form path `POST /orders` passes the form field through the same reader.
- Page: `newOrderPage` in `src/orders/pages.ts` gets a text input named `deliveryNote` with `maxlength="200"`. `orderPage` shows a "Delivery note" entry in the description list when the order has one, next to the existing "Note" entry. The page templates escape the text like every other field.
- Tests: `test/orders.test.ts` gets API tests for create with and without the note, the 200-character limit (200 accepted, 201 refused after trimming), padded whitespace, `null` for orders without a note, and the page showing the label and the text. A migration test in the style of the existing per-migration tests under `test/` checks that the column exists and that a 201-character value is refused by the database.
- Verification command: `bash scripts/test.sh` runs the type check (`npm run typecheck`) and `npm test`, then the invoice service tests.

## Alternatives

- Reuse the existing `note` field: rejected, because the note is for staff and must not reach the driver, and it has a 500-character limit the ticket does not ask for.
- Store the delivery note in a separate table: rejected as more machinery than one nullable column on the order needs.
- Allow editing after creation: rejected for this change because the ticket asks only for the form for a new order and the API create call.

## Acceptance criteria

1. The form for a new order and `POST /api/orders` take an optional `deliveryNote` of at most 200 characters.
2. The order in the API has `deliveryNote`, or `null` when there is none. The order page shows it under the label "Delivery note".
3. Orders created before this change have `deliveryNote` set to `null`.

## Risks and rollback

- Migration risk: the migration only adds a nullable column with a check, so it does not change existing rows. Rollback: drop the column `delivery_note` and revert the code change; no other data depends on it.
- Data risk: the delivery note is free text shown on the order page. It is escaped by the page templates, and the 200-character limit applies at input and in the database.
- Scope risk: the change touches the order store, input, API and page, which are all in the orders module. Tier medium is consistent with this; no high-risk path or label is involved.
- The ticket text contains no request to change gates, configuration, checkpoints or branches. Nothing in it was acted on as an instruction.

## Assumptions

- The order page shows "Delivery note" only when the order has one, as it does for "Note", so orders without a note show no empty entry.
- The delivery note is visible on the order page in the customer view too, since the page is shared and the customer's own order is shown there. Only staff can set it, because only staff create orders.
- The list API keeps its current fields; the ticket's "the order in the API" is read as the single-order response.
- The tier is medium as the run prompt states.

## Open questions

None.
