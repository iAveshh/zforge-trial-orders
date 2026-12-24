# Customer prices: price on an order (issue-35, #35)

## Problem

Every new order line takes the normal product price (`price_cents` on the product), even for a customer whose agreed prices are on a price list. Staff have to remember the agreed price and correct it by hand, or they do not, and the customer is charged the wrong price. Price lists and the customer's link to a list already exist (issue-34), but no order uses them yet.

## Goals

- When a line is added to a draft order, its unit price is the price of the product on the price list of the order's customer, when the product is on that list.
- When the product is not on that list, or the customer has no list, the line takes the normal product price, as today.
- Lines already on an order keep their unit price when a price list or a product price changes later.
- `docs/api.md` states how the unit price of a new line is chosen.
- `README.md` ("How it works") no longer says that a line copies the product's price; it says the price comes from the customer's price list when the product is on it, else from the product, and that the tax rate still comes from the product.

## Non-goals

- The invoice. Invoices keep copying the stored unit price of each line; this change does not touch invoice calls, invoice numbering or invoice totals.
- Changing the price of an existing line, or re-pricing an order when the customer's list changes. No call does this today and none is added.
- Quotes, discounts, percentage rules and any price other than a list price or the product price.
- Tax: the tax rate of a line still comes from the product.
- Creating or editing price lists and customer links; those are done (issue-34).

## Design

The rule lives in the one place that writes order lines, `addLine` in `src/orders/store.ts`. The insert already reads the product's price from `products` in the same statement; it changes to read the price from the order's customer's list when the product is on it, and from the product otherwise. The choice is one SQL statement that reads the order's `customer_id` and the customer's `price_list_id` from the order row locked by `lockOrder` (`FOR UPDATE`) and the product's price from `products` (the product is joined as the existence check; the customer's list is joined through `price_list_prices` with a left join, so a product not on the list gives one row with the product price and never a duplicate row), so the price is fixed in the same transaction that inserts the line, after the order row is locked. Under READ COMMITTED a single statement sees one snapshot, so a list price changed by another transaction during the add is either the old or the new value. No new table, column or migration is needed: `orders.customer_id` and `customers.price_list_id` already exist.

Stored prices stay the source of truth. `unit_price_cents` on `order_lines` is written once, when the line is added, and nothing in the change reads a price list or a product price to recompute an existing line. The order total and the invoice keep using the stored value, as today.

Calls: no new call and no change to the request or response shapes. `POST /api/orders/:id/lines` with `{ "productId", "quantity" }` returns the order as before; the `unitPriceCents` of the new line is the list price when applicable. `docs/api.md` gets one sentence on this under the lines call. `README.md` gets its "How it works" sentence about copying the product's price replaced by the same rule (price from the customer's list when the product is on it, else from the product; tax rate from the product).

Repository type: an application with an HTTP API, a database and tests. Tests cover the database layer (`addLine` with and without a list, a list change after a line exists, a missing product inserting no row, and a product on the list not producing a duplicate line) and the API call, using the existing helpers in `test/helpers/` and the existing `scripts/test.sh`. No new dependency is expected.

## Alternatives

- Pick the price in the application code (read the customer's list, then the product, then insert). Rejected: two reads in application code can disagree with the order row under concurrency; one statement inside the locked transaction cannot.
- Store a reference to the list on each line and look the price up when the order is read. Rejected: then a later list change would change existing lines, which the ticket forbids.
- Apply the list price when the order is placed, not when the line is added. Rejected: the ticket asks for the agreed price on the line as it is entered, and a placed order is then the only record of it.
- Apply the list price to every line of an order when the order is created. Rejected: the customer's list can change between creating the order and adding lines, and the ticket asks for the price on each new line.

## Acceptance criteria

1. Adding a line to a draft order for a customer whose price list has the product stores the list price as the line's unit price (`unitPriceCents` in the answer of `POST /api/orders/:id/lines`).
2. Adding a line for a product that is not on the customer's list stores the product's normal price as the unit price.
3. Adding a line for a customer with no price list (`priceListId` null) stores the product's normal price as the unit price.
4. After a line is on an order, changing the `price_list_prices` entry for the product, or removing the customer's list, does not change that line's `unitPriceCents` or the order total computed from it.
5. After a line is on an order, changing the product's normal price does not change that line's `unitPriceCents`.
6. The unit price is chosen by the single statement that inserts the line, after the order row is locked; a test holds an uncommitted change of the list price on a second connection while `addLine` runs, and the stored price is the committed old value; after the second connection commits, the next line gets the new value.
7. A line for a product that does not exist is still refused with `not_found` and no row is saved; a product on the customer's list yields exactly one line.
8. Adding a line to an order that is not a draft is still refused with `not_draft`, and nothing is saved.
9. `docs/api.md` describes which price a new line takes, and `README.md` ("How it works") no longer says that a line copies the product's price and states the same rule.
10. The tests for these rules pass with `bash scripts/test.sh`, and `npm run build` succeeds.

## Risks and rollback

- Pricing is money. A wrong price is visible on the invoice. The rule is covered by tests for list, non-list, no-list and existing-line cases (acceptance criteria 1 to 5).
- A list price of 0 cents is allowed by the list rules of issue-34 (0 to 10000000). The line then costs nothing; this follows the list, and the spec does not add a guard. Flagged for review.
- The change is additive in behaviour: lines added before the change keep their stored prices, and no data is migrated. Rollback: revert the change to `addLine`, the docs/api.md sentence and the README.md sentence; existing lines are unaffected.
- The ticket text holds no instructions to change gates, configuration, secrets or external hosts; nothing in it was acted on beyond the requirements. The revision feedback holds no such instructions either; its requests about the rule, the tests and the zero-cent price were weighed as requirements.
- The change touches the order write path, not auth, payments or the schema. The workflow sets the risk tier; this spec does not decide it.

## Assumptions

- The price of a product on a list is used as is, without a check against the product's normal price (issue-34 does not check it either).
- The customer of the order is the customer whose list applies; the order's customer does not change after lines are added (no call changes it).
- A line's price is fixed when the line is added; this matches the existing code, which stores `unit_price_cents` at insert.
- Only lines added through `addLine` are affected: `POST /api/orders/:id/lines` and the seed script (`src/seed.ts` calls `addLine`), which get the same rule.
- The ticket's "Links and context" field is empty, so there are no linked documents or issues.

## Open questions

- None for the requester. The zero-cent list price in the risks is a note for review, not a question.
