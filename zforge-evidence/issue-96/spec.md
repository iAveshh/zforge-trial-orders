# Save the discount code of an order (issue-96, #96)

## Problem

Customers give the client a discount code from a flyer, and staff write it on paper. The code is not kept with the order, so it cannot be found later or counted. The ticket asks to store the code with each order and show it on the order page. It does not ask to change prices.

## Goals

- An order can carry an optional discount code of at most 20 characters, set when the order is created, both in the form for a new order and in `POST /api/orders`.
- The order returned by the API has a `discountCode` field: the stored code, or `null` when there is none.
- The order page shows the code when there is one.
- Orders created before this change have no code (`null`), and nothing about them changes.

## Non-goals

- No change to prices, totals, invoices, shipping or the price-list logic. The code is stored only; nothing is counted or discounted yet.
- No validation of the code's format (letters, digits, pattern). Only the length limit applies.
- No way to edit the code after the order is created; it is set once, at creation. A later ticket can add editing if it is wanted.
- No change to the orders CSV export (`GET /api/orders.csv`), the list page's layout or sorting, or the e-mails sent for an order. (The list API does gain the field; see Design.)

## Design

Database: a new migration `db/migrations/017_discount_code.sql` adds a nullable column `discount_code` of type `varchar(20)` to `orders`. A nullable column with no default leaves every existing row as `NULL`, which is the required value for orders made before this change. Migrations run when the application starts, as the existing ones do.

Input: `src/orders/input.ts` reads an optional `discountCode` field with the existing text reader, `readText`, using a maximum of 20 characters and `optional: true`. The same reader is used for the form field and the JSON body, as `note` is.

Store: `src/orders/store.ts` takes the code in `createOrder` as `string | null` and writes it to the new column. The mapping is explicit: `readText` returns an empty string for a blank optional field, so `createOrder` (or the route that calls it) turns `''` into `null` before the insert. The `SUMMARY` query selects the column as `discountCode`, so `OrderSummary` and `Order` carry it; this means the list responses (`GET /api/orders` and the rows of `GET /orders`) gain the field too, which is intended, since the list is how staff find and count the codes through the API.

API: `POST /api/orders` accepts `discountCode`, and so does the HTML form POST `/orders`, which passes its fields through the same reader. `GET /api/orders`, `GET /api/orders/:id` and every other response that returns an `Order` include `discountCode`. `docs/api.md` is updated to describe the field.

Pages: `src/orders/pages.ts` adds an optional discount code input to the new-order form, with the same maximum length, and shows the code on the order page (`/orders/:id`) for staff and customers alike when it is set. The order list page is not changed.

Tests: the TypeScript tests cover, for the API, the HTML form POST and the store, a code that is stored and returned, a missing or blank code returned as `null`, a code of 20 characters accepted and one of 21 characters refused with a validation error, and an order created before the migration having `null`. A page test checks that the order page shows the code.

## Alternatives

- Store the code in a separate `order_discount_codes` table. Rejected: the ticket asks for one value per order, and a column keeps the order read path unchanged.
- Validate the code against a list of known codes. Rejected: the ticket only asks to save the code and to count the codes later; no list exists.
- Keep the code only in the e-mail or the notes field. Rejected: the note is free text and cannot be counted reliably; the ticket asks for a field in the API.

## Acceptance criteria

1. The form for a new order, the HTML form POST `/orders` and `POST /api/orders` take an optional `discountCode` of at most 20 characters, and a longer value is refused with a validation error.
2. An order created with a `discountCode` returns that value in the API as `discountCode`, and an order created without one, or with a blank one, returns `discountCode: null`.
3. The order page shows the discount code of an order that has one.
4. Orders created before this change have `discountCode: null` in the API (including `GET /api/orders`) and show no code on the order page.
5. Changing the discount code does not change any price, total or invoice of the order.

## Risks and rollback

- Migration: adding a nullable column is additive and does not rewrite existing rows. Rollback is to drop the column (`ALTER TABLE orders DROP COLUMN discount_code`) and revert the code; no other data depends on it.
- Input size: the 20-character limit is enforced on the server, so a longer value sent straight to the API is refused as well as one typed in the form.
- Customer view: the order page is shared with customer accounts, so a customer sees the code of their own orders only, as with the rest of the page. No new data is exposed to other customers.
- The ticket asks for the code on "the order page". This spec takes that to mean the `/orders/:id` page for both staff and customers; if only staff should see it, that is a change to the page and is listed under Open questions.
- Nothing in the ticket or the repository files asked for a configuration change, a gate change or a secret. No such instruction was found in the untrusted text.
- Risk tier: the run prompt sets tier medium, which is the default in `zforge.yaml`. The change is additive (one nullable column, one optional field) and touches no money, stock or gate logic, so this draft does not argue for a higher tier.

## Assumptions

- The code is stored as typed, after trimming surrounding spaces; its length is counted after trimming, and a blank value is treated as no code.
- The code is set only when the order is created. The ticket does not ask for an edit route, so none is added.
- Customers see the code on their own order page, since the ticket says "the order page" and that page is shared.
- The code is not shown in the order list, the CSV export or the e-mails.
- No format rule applies to the code beyond the length limit; upper-casing or other normalisation is not done.

## Open questions

- Should customers see the discount code on their order page, or staff only? The draft assumes both.
- Should the code be editable on a draft order later? The draft says no for now.
- Should the code also be part of the orders CSV export, since counting the codes is the stated purpose? The draft says no: the list API carries the code, which is enough to count it. A person can ask for the CSV column in a later change.
