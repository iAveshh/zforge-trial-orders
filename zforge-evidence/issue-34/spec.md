# Customer prices: price lists (issue-34, #34)

## Problem

The agreed prices are kept in a spreadsheet that only one person has. The application has one price per product (`priceCents` on the product) and no way to hold agreed prices per customer group, so the agreed prices cannot be looked up or maintained in the application.

## Goals

- Price lists can be created and listed through the API. Each list has an `id`, a `name` and its `prices`.
- A product's price on a list can be set: added when new, changed when already on the list.
- A customer can be given a price list, and the link can be removed again.
- `docs/api.md` describes the new calls and their errors.

## Non-goals

- Using the prices of a list on orders, quotes or invoices. Orders keep using the product price; this is the next part of the feature.
- Editing or deleting a price list, or removing a single price from a list (not in the ticket).
- Import of the spreadsheet. The lists are entered through the API.
- Currency and tax handling: prices stay whole cents, as for products.

## Design

Data:

- A `price_lists` table: `id`, `name` (text, required; trimmed; 1 to 200 characters; no zero byte; a name that is only spaces counts as empty).
- A `price_list_prices` table: `price_list_id`, `product_id`, `price_cents` (whole number from 0 to 2147483647). One row per product per list, enforced by a unique key on `(price_list_id, product_id)`; setting a price is an upsert.
- A nullable `price_list_id` column on `customers`, referencing `price_lists`. `null` means no list.
- The schema change is made where the repository already defines its schema; the plan names that place. No new migration tool is introduced.

Calls (JSON, same error body and checks as the other `/api/` calls):

- `POST /api/price-lists` with `{ "name": "Trade" }` adds a list and returns it with `prices: []`.
- `GET /api/price-lists` returns `{ "priceLists": [ ... ] }`, oldest first, each with `id`, `name` and `prices`. Each price is `{ "productId", "priceCents" }`.
- `POST /api/price-lists/:id/prices` with `{ "productId": 1, "priceCents": 590 }` sets the price of the product on the list and returns the list.
- `POST /api/customers/:id/price-list` with `{ "priceListId": 1 }` gives the customer that list; `{ "priceListId": null }` removes it. Returns the customer.
- Addition beyond the ticket: `GET /api/customers` and `POST /api/customers` also return `priceListId` for each customer (`null` when none), so a client can see the link. Adding a customer does not take a list. Nothing else in those answers changes.

Errors reuse the existing codes and the `:id` rules of the other calls:

| Call | Codes |
|---|---|
| `POST /api/price-lists` | `invalid_input`, `too_large`, `foreign_origin`, `internal_error` |
| `GET /api/price-lists` | `internal_error` |
| `POST /api/price-lists/:id/prices` | `invalid_input` (body, or price out of range), `not_found` (list or product), `too_large`, `foreign_origin`, `internal_error` |
| `POST /api/customers/:id/price-list` | `invalid_input` (body, or `priceListId` not a whole number or null), `not_found` (customer or list), `too_large`, `foreign_origin`, `internal_error` |
| `GET /api/customers`, `POST /api/customers` | unchanged codes; `internal_error` covers the new field |

`docs/api.md` gets these rows in its Errors table as well as the call descriptions.

Repository type: an application with an HTTP API, a database and tests. Tests cover the database layer and the API calls, and the existing `scripts/test.sh` runs them. No new dependency is expected.

## Alternatives

- Store the agreed prices as a column on the product, one column per list. Rejected: the number of lists is not fixed and each new list would change the schema.
- Keep the spreadsheet and import it on demand. Rejected: the ticket asks for the prices to be in the application, and an import would still need the list to exist in the application.
- A separate customer-to-list table. Rejected: a customer has at most one list, so a nullable column is enough.

## Acceptance criteria

1. `POST /api/price-lists` with `{ "name": "Trade" }` adds a price list and returns it with `id`, `name` and `prices` (an empty array).
2. `GET /api/price-lists` returns `{ "priceLists": [ ... ] }` with every list, each with `id`, `name` and `prices`.
3. `POST /api/price-lists/:id/prices` with `{ "productId": 1, "priceCents": 590 }` adds the product to the list at 590 cents; sending the same product again with another price changes it, and the list holds one price for that product.
4. `POST /api/customers/:id/price-list` with `{ "priceListId": 1 }` gives the customer that list; with `{ "priceListId": null }` the customer has no list afterwards.
5. `GET /api/customers` and `POST /api/customers` return `priceListId` for each customer, `null` when the customer has no list.
6. A list name that is missing, not text, empty after trimming, containing a zero byte, or longer than 200 characters is refused with `invalid_input` and nothing is saved.
7. A price that is not a whole number, is below 0 or above 2147483647, or is missing is refused with `invalid_input` and nothing is saved.
8. A `priceListId`, `productId` or customer or list `:id` that does not exist is refused with `not_found` and nothing is saved.
9. `docs/api.md` describes the four new calls, their bodies, their answers and their error codes (in the Errors table too), and the `priceListId` field of customers.
10. The tests for these calls pass with `bash scripts/test.sh`, and `npm run build` succeeds.

## Risks and rollback

- Schema change on the customers table: the new column is nullable and has no default, so existing rows keep working. Rollback: drop the new column and the two tables; no existing data changes.
- The rule that names may repeat and the price ceiling are assumptions (see below); both are easy to tighten later.
- The ticket's "Out of scope" says prices are not used on orders. Nothing in this change alters order totals, so the existing order and invoice calls keep their results.
- The ticket text holds no instructions to change gates, configuration or secrets; nothing in it was acted on beyond the requirements.
- The change touches the schema and the API, but not auth, payments or invoices. The workflow sets the risk tier; this spec does not decide it.

## Assumptions

- Price list names may repeat; the `id` identifies a list.
- The price ceiling is 2147483647 cents (the largest 32-bit integer), chosen here because the ticket gives no bound.
- A product is priced on a list only if it exists; prices are not checked against the product's own price.
- Customers keep their list when their other details change; no call changes the list as a side effect.
- `GET /api/price-lists` lists lists by `id`, oldest first.
- Ticket "Links and context" is empty, so there are no linked documents or issues.

## Open questions

- Should a list name be unique? The ticket does not say; this draft allows repeats. The requester may answer in a PR or issue comment.
- Should a price on a list be removable? Not in the ticket; left out of scope.
