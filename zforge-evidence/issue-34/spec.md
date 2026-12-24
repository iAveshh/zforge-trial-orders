# Customer prices: price lists (issue-34, #34)

## Problem

The agreed prices are kept in a spreadsheet that only one person has. The application has one price per product (`priceCents` on the product) and no way to hold agreed prices per customer group, so the agreed prices cannot be looked up or maintained in the application.

## Goals

- Price lists can be created and listed through the API. Each list has an `id`, a `name` and its `prices`.
- A list name is unique regardless of case; a taken name is refused with a clear error.
- A product's price on a list can be set: added when new, changed when already on the list.
- A customer can be given a price list, and the link can be removed again.
- `docs/api.md` describes the new calls and their errors.

## Non-goals

- Using the prices of a list on orders, quotes or invoices. Orders keep using the product price; this is the next part of the feature.
- Editing or deleting a price list, and removing a single price from a list (the requester confirmed this stays out of scope).
- Import of the spreadsheet. The lists are entered through the API.
- Currency and tax handling: prices stay whole cents, as for products.

## Design

Data:

- A `price_lists` table: `id`, `name` (text, required; trimmed; 1 to 200 characters; no zero byte; a name that is only spaces counts as empty). A unique index on the lower-cased trimmed name makes names unique regardless of case.
- A `price_list_prices` table: `price_list_id`, `product_id`, `price_cents` (whole number from 0 to 10000000, the same limit as a product price in `readProduct`, `src/products/store.ts`). One row per product per list, enforced by a unique key on `(price_list_id, product_id)`; setting a price is an upsert.
- A nullable `price_list_id` column on `customers`, referencing `price_lists`. `null` means no list.
- The schema change is made where the repository already defines its schema; the plan names that place. No new migration tool is introduced. If that place is a numbered series of migrations, the new migration takes the next free number when it is built, not a number fixed here.

Calls (JSON, same error body and checks as the other `/api/` calls):

- `POST /api/price-lists` with `{ "name": "Trade" }` adds a list and returns it with `prices: []`. A name that another list already has, ignoring case, is refused with `name_taken` (409) and nothing is saved; a clash found by the unique index during a concurrent insert gives the same answer, not `internal_error`.
- `GET /api/price-lists` returns `{ "priceLists": [ ... ] }`, oldest first, each with `id`, `name` and `prices`. Each price is `{ "productId", "priceCents" }`.
- `POST /api/price-lists/:id/prices` with `{ "productId": 1, "priceCents": 590 }` sets the price of the product on the list and returns the list.
- `POST /api/customers/:id/price-list` with `{ "priceListId": 1 }` gives the customer that list; `{ "priceListId": null }` removes it. Returns the customer.
- Addition beyond the ticket: `GET /api/customers` and `POST /api/customers` also return `priceListId` for each customer (`null` when none), so a client can see the link. Adding a customer does not take a list. Nothing else in those answers changes.

Errors reuse the existing codes and the `:id` rules of the other calls, plus one new code, `name_taken` (409, "Another price list already has the name."), which follows the pattern of the existing `code_taken` on products:

| Call | Codes |
|---|---|
| `POST /api/price-lists` | `invalid_input`, `name_taken`, `too_large`, `foreign_origin`, `internal_error` |
| `GET /api/price-lists` | `internal_error` |
| `POST /api/price-lists/:id/prices` | `invalid_input` (body, or price out of range), `not_found` (list or product), `too_large`, `foreign_origin`, `internal_error` |
| `POST /api/customers/:id/price-list` | `invalid_input` (body, or `priceListId` not a whole number or null), `not_found` (customer or list), `too_large`, `foreign_origin`, `internal_error` |
| `GET /api/customers`, `POST /api/customers` | unchanged codes; `internal_error` covers the new field |

`docs/api.md` gets these rows (including `name_taken`) in its Errors table as well as the call descriptions.

Repository type: an application with an HTTP API, a database and tests. Tests cover the database layer and the API calls, and the existing `scripts/test.sh` runs them. No new dependency is expected.

## Alternatives

- Store the agreed prices as a column on the product, one column per list. Rejected: the number of lists is not fixed and each new list would change the schema.
- Keep the spreadsheet and import it on demand. Rejected: the ticket asks for the prices to be in the application, and an import would still need the list to exist in the application.
- A separate customer-to-list table. Rejected: a customer has at most one list, so a nullable column is enough.
- Allow repeated list names and tell lists apart by `id` only. Rejected after the requester's feedback: a unique name, regardless of case, is what the requester asked for.

## Acceptance criteria

1. `POST /api/price-lists` with `{ "name": "Trade" }` adds a price list and returns it with `id`, `name` and `prices` (an empty array).
2. `GET /api/price-lists` returns `{ "priceLists": [ ... ] }` with every list, each with `id`, `name` and `prices`.
3. `POST /api/price-lists/:id/prices` with `{ "productId": 1, "priceCents": 590 }` adds the product to the list at 590 cents; sending the same product again with another price changes it, and the list holds one price for that product.
4. `POST /api/customers/:id/price-list` with `{ "priceListId": 1 }` gives the customer that list; with `{ "priceListId": null }` the customer has no list afterwards.
5. `GET /api/customers` and `POST /api/customers` return `priceListId` for each customer, `null` when the customer has no list.
6. A list name that is missing, not text, empty after trimming, containing a zero byte, or longer than 200 characters is refused with `invalid_input` and nothing is saved.
7. A list name that equals an existing list's name after trimming and ignoring case (for example `Trade` and ` trade `) is refused with `name_taken` (409) and nothing is saved; the existing list is unchanged.
8. A price that is not a whole number, is below 0 or above 10000000, or is missing is refused with `invalid_input` and nothing is saved.
9. A `priceListId`, `productId` or customer or list `:id` that does not exist is refused with `not_found` and nothing is saved.
10. `docs/api.md` describes the four new calls, their bodies, their answers and their error codes (in the Errors table too, including `name_taken`), and the `priceListId` field of customers.
11. The tests for these calls pass with `bash scripts/test.sh`, and `npm run build` succeeds.

## Risks and rollback

- Schema change on the customers table: the new column is nullable and has no default, so existing rows keep working. Rollback: drop the new column and the two tables; no existing data changes.
- The unique name rule adds a new error code (`name_taken`); it is additive and clients that do not know it still get a 409 with a readable message.
- The price ceiling (10000000 cents, as for product prices) is an assumption; it is easy to change later, and a later change must keep the list limit and the product limit equal, because a list price replaces the product price on an order line in the next part.
- The ticket's "Out of scope" says prices are not used on orders. Nothing in this change alters order totals, so the existing order and invoice calls keep their results.
- The ticket text and the feedback hold no instructions to change gates, configuration or secrets; nothing in them was acted on beyond the requirements.
- The change touches the schema and the API, but not auth, payments or invoices. The workflow sets the risk tier; this spec does not decide it.

## Assumptions

- The price ceiling is 10000000 cents, the same limit as a product price (`readProduct` in `src/products/store.ts`), as the requester asked in the revision; the ticket gives no bound of its own.
- A product is priced on a list only if it exists; prices are not checked against the product's own price.
- Customers keep their list when their other details change; no call changes the list as a side effect.
- `GET /api/price-lists` lists lists by `id`, oldest first; the prices of each list are listed by `productId`, lowest first.
- Name uniqueness ignores case and surrounding spaces, which is how "regardless of case" is read here.
- Ticket "Links and context" is empty, so there are no linked documents or issues.

## Open questions

None.
