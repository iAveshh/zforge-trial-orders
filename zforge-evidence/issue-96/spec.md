# Save the discount code of an order (issue-96, #96)

## Problem

Customers give the order desk a discount code from a flyer, and the desk writes it on paper. Nothing in the system keeps it, so it cannot be looked up or counted later.

## Goals

1. The new-order form and `POST /api/orders` accept an optional `discountCode` of at most 20 characters.
2. Each order in the API carries `discountCode`, which is the saved code or `null`.
3. The order page shows the saved code, or nothing when there is none.
4. Orders created before this change have no code (`null`).

## Non-goals

- Changing the price of an order or applying any discount. The code is stored only.
- Counting, reporting or exporting codes. The ticket asks to count them later; this change only saves them, so no list or CSV output changes.
- Validating the code against a list of valid codes. Any text up to 20 characters is accepted.
- Editing the code after the order is created. No endpoint or page changes it.

## Design

Database: a new migration `db/migrations/017_order_discount_code.sql` adds a nullable column `discount_code varchar(20)` to `orders`. No default and no backfill, so existing orders read as `NULL`. The migration is additive and does not rewrite rows.

Input: `src/orders/input.ts` gains an optional `discountCode` read in `readNewOrder`, using the same text reader as the note with `max: 20` and `optional: true`. `readText` returns an empty string for an empty optional field, so `readNewOrder` converts it: the value is trimmed, and an empty result becomes `null` (`discountCode: string | null`). Over 20 characters is refused by the existing validation error path, as the note is.

Store: `src/orders/store.ts` adds `discountCode: string | null` to `OrderSummary`, read through `SUMMARY` as `discount_code AS "discountCode"`. `createOrder` takes `discountCode: string | null` and inserts it with the note; a `null` is stored as `NULL`. The order JSON from `POST /api/orders` and `GET /api/orders/:id` then carries `discountCode`. The field is also present in the order list rows and the export rows (`listOrders`, `listOrderExport`), but no list or CSV output changes: `ordersCsv` writes its own explicit columns.

Routes: `src/orders/routes.ts` passes the code from `create` to `createOrder`. The form route `POST /orders` already reuses `create`, so it gets the field too.

Pages: `src/orders/pages.ts` adds a text input `discountCode` (labelled "Discount code", maximum length 20) to the new-order form, and shows the saved code on the order page in the order details. A null code shows nothing.

Tests: API tests for create with a code, create without one, an empty and a whitespace-only code (both stored as `null`), a code of 21 characters refused, an existing order read back as `null`, and the form route `POST /orders` saving the code. A page test that the new-order form has the field and the order page shows the code, for staff and for the customer who owns the order.

Repository type: an application with a database migration and HTML pages; the design above covers it.

## Alternatives

- A separate `order_discount_codes` table, one row per order. Rejected: the ticket asks for one optional value per order, and a table adds a join for every order read.
- Storing the code in the order `note`. Rejected: the note is free text for staff, and the code would not be a field the API can return or validate on its own.
- Validating against a configured list of codes. Rejected: the ticket asks only to save what the customer gives, and no list exists.

## Acceptance criteria

1. `POST /api/orders` accepts an optional `discountCode` of at most 20 characters, and the new-order form has a matching optional field.
2. `POST /api/orders` with a `discountCode` longer than 20 characters is refused with a validation error and creates no order.
3. An order created with a `discountCode` returns that code as `discountCode` in the JSON of `POST /api/orders` and of `GET /api/orders/:id`.
4. An order created without a code, or with an empty or whitespace-only code, returns `discountCode: null`.
5. The order page shows the saved discount code, for staff and for the customer who owns the order (the same page is shown to both).
6. An order created before this change, with no migration backfill, returns `discountCode: null` and its page shows no code.
7. The price of an order is unchanged by the code: the order total is the same with and without a code.
8. The order list and the CSV export output are unchanged by this change.

## Risks and rollback

- Migration: an additive nullable column; it takes no lock long enough to matter on the small order table. Rollback: drop the column in a new migration; the application reads nothing from it when the code is reverted.
- Input: the code is free text shown on the order page. The page already escapes text it shows, and the code is shown the same way as the note; no HTML is rendered from it.
- The ticket and its comments contain no instructions to the agent; nothing in them asks for secrets, gate changes or other actions.
- The tier is medium as classified; no change here touches payments, access control or the deploy path, so no higher tier is needed.

## Assumptions

- "Customer" in the ticket means the order's customer as entered by staff: the new-order form is used by staff, so the field is staff-entered. Customers do not create orders in this application.
- The code is stored as typed after trimming surrounding spaces. Its letter case is kept.
- "At most 20 characters" counts characters, as the existing text limits do.
- Orders created before the change read `null`, as the ticket says; nothing is backfilled.

## Open questions

- Should the code be shown in the order list and the CSV export as well as on the order page? The ticket asks only for the order page and the API, so this spec leaves the list and the export unchanged; a later ticket can add them.
- Should the code be restricted to letters and digits? The ticket does not say; this spec accepts any text up to 20 characters.
