# Customer prices: price on an order line

## Why

New order lines always took the normal product price, so a customer with agreed prices on a price list was charged the wrong price unless staff corrected each line by hand.

## What changed

- `addLine` (the one place that writes order lines) now picks the unit price in the same insert statement that adds the line, after the order row is locked. If the order customer's price list has the product, the list price is used; otherwise the product's normal price is used. The tax rate still comes from the product.
- Lines already on an order keep their stored unit price when a list or a product price changes later. Invoices and totals are unchanged.
- `docs/api.md` states which price a new line takes, under the lines call. The "How it works" section of `README.md` gives the same rule in place of the old "copies the price" sentence.
- New tests in `test/order-line-prices.test.ts` and one API test in `test/orders.test.ts`.

## How verified

Automated checks, run by the workflow after the build: `bash scripts/test.sh` (typecheck and the full test suite) and `npm run build`. Both exit 0.

Manual checks: `docs/api.md` and `README.md` were read against the rule in the spec.

Not verified:
- A list price of 0 cents is accepted by the list rules and gives a free line. The spec flags this for review; no guard was added.
- Concurrency is checked by one test with one open change on a second connection, not by a load test.

Acceptance criteria:
- AC1: test/order-line-prices.test.ts "a customer whose list has the product gets the list price on a new line" and test/orders.test.ts "gives a new line the list price of the order customer when the product is on the list" - passed
- AC2: test/order-line-prices.test.ts "a customer whose list does not contain the product gets the normal product price" - passed
- AC3: test/order-line-prices.test.ts "a customer with no list gets the normal product price on a new line" - passed
- AC4: test/order-line-prices.test.ts "keeps the list price of a line when the list price changes or the list is removed" - passed
- AC5: test/order-line-prices.test.ts "keeps the price of a line when the product price changes" - passed
- AC6: test/order-line-prices.test.ts "stores the committed list price and does not wait for the open change" - passed
- AC7: test/order-line-prices.test.ts "refuses a missing product with not_found and saves no line" and "a product on the list gives exactly one line" - passed
- AC8: test/order-line-prices.test.ts "refuses a line on an order that is placed, with not_draft, and saves no line" - passed
- AC9: manual check of docs/api.md (lines call paragraph) and README.md ("How it works") against the spec - passed
- AC10: `bash scripts/test.sh` and `npm run build` exit 0 - passed

## Risk and rollback

Pricing is money, so each case (list, no list, product not on the list, existing line, missing product, placed order) has a test. The change is additive in behaviour: lines added before it keep their stored prices and no data is migrated. No schema change, no new dependency. Rollback: revert the change to `addLine`, the `docs/api.md` paragraph and the `README.md` sentence; existing lines are unaffected.

## Out of scope

Invoices, invoice numbering and totals; changing the price of an existing line or re-pricing an order when a customer's list changes; quotes, discounts and percentage rules; tax rules; creating or editing price lists and customer links (done in the earlier price-list change).
