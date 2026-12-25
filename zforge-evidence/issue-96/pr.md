# Save the discount code of an order

## Why

Staff write the discount code of a customer's order on paper, so it cannot be found or counted later. This change keeps the code with the order and shows it on the order page. Prices, totals and invoices do not change.

## What changed

- A migration adds a nullable `discount_code` column (up to 20 characters) to `orders`. Orders made before it stay `null`.
- `POST /api/orders`, the new-order form and the HTML form POST `/orders` take an optional `discountCode`. A blank value means no code. A value over 20 characters is refused.
- The order answers in the API, including each item of `GET /api/orders`, carry `discountCode`: the stored code, or `null`.
- The order page (`/orders/:id`) shows a "Discount code" row when the order has a code.
- `docs/api.md` describes the new field.

## How verified

Automated checks, run on the branch:

- The full test suite (`bash scripts/test.sh`, type check and tests) passed.
- The build (`npm run build`) passed.

Manual checks: none were run.

Not verified: a visual check of the new form field and the order page in a browser.

Acceptance criteria:

- AC1: test/discount-code.test.ts "accepts a code of exactly 20 characters and refuses one of 21, creating no order" - passed
- AC1: test/discount-code.test.ts "refuses a code of 21 characters with the form message, creating no order" - passed
- AC2: test/discount-code.test.ts "returns null for no code, and for a blank code" - passed
- AC2: test/discount-code.test.ts "stores the code and returns it in the answer and in the list" - passed
- AC3: test/order-page-discount-code.test.ts "shows the discount code of an order that has one" - passed
- AC4: test/discount-code-migration.test.ts "adds a discount_code column that is null for an order made before the migration" - passed
- AC4: test/discount-code.test.ts "shows null for an order made with no code, as for an order made before the change" - passed
- AC5: test/discount-code.test.ts "gives orders with and without a code the same prices, totals and invoice" - passed

## Risk and rollback

The change is additive: one nullable column and one optional field. It touches no price, stock, invoice or gate logic. Rollback is to drop the column (`ALTER TABLE orders DROP COLUMN discount_code`) and revert the code. No other data depends on it.

The spec leaves one question for the human reviewer: the code is shown on the order page for customers as well as staff, as the spec assumes. If only staff should see it, the page needs a change.

## Out of scope

- Changing prices, totals or invoices because of the code.
- Validating the code's format, and normalising its letter case.
- Editing the code after the order is created.
- The orders CSV export, the order list's layout, and the e-mails sent for an order.
