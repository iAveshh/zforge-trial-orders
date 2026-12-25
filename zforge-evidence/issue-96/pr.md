# Save the discount code of an order

## Why

Staff write the discount code of a customer's order on paper, so it cannot be found or counted later. The ticket asks to keep the code with the order and to show it on the order page. Prices do not change.

## What changed

Planned, not built yet:

- A migration adds a nullable `discount_code` column (up to 20 characters) to `orders`; existing orders stay `null`.
- `POST /api/orders`, the new-order form and the HTML form POST `/orders` take an optional `discountCode`; the orders returned by the API (including `GET /api/orders`) have `discountCode`, or `null`.
- The order page shows the code when there is one.
- `docs/api.md` describes the new field.

## How verified

Not built yet. The plan is to verify with the TypeScript and page tests: a stored and returned code, a blank code as `null`, a 20-character code accepted and a 21-character code refused, an order created before the migration showing `null`, and the order page showing the code. zforge-verify rewrites this section with the full picture.

## Risk and rollback

The change is additive: one nullable column and one optional field, with no change to prices, stock or invoices. Rollback is to drop the column and revert the code.

## Out of scope

- Changing prices, totals or invoices from the code.
- Validating the code's format, editing the code after the order is created, and the orders CSV export.
