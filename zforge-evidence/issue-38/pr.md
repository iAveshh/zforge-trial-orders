# Agreed price on the invoice

## Why

Customers ask whether the invoice shows the price they agreed. Order lines priced from a customer's price list showed no sign of it on the invoice, and the normal price of the product was not kept on the line.

## What changed

- A new migration adds two columns to order lines: whether the price came from the customer's price list, and the product's normal price at the time the line was added. Existing lines read as not agreed, with no normal price.
- Adding a line stores both facts in the same statement that prices it. The price rule itself is unchanged.
- The invoice service receives both facts for each line. Its request check accepts requests without them and refuses bad values with the existing invalid-input reply.
- The invoice page and the printable invoice show `Agreed price, normal price {amount}` as a second line in the product cell of agreed lines. Other lines look as before.
- The API and README docs name the new fields and the label.

## How verified

Command run: `bash scripts/test.sh && npm run build`. It passed: the type check, the Vitest suite and the invoice-service tests all passed, and the build exit code was 0. Golden copies of the invoice HTML for lines that are not agreed were compared and matched.

- AC1: test/order-line-prices.test.ts "marks a line priced from the list and keeps the normal price of the product at that time" - passed
- AC2: test/order-line-prices.test.ts "leaves a line not agreed, with no normal price, when the customer has no list or the list lacks the product" - passed
- AC3: test/agreed-prices-migration.test.ts "reads a line written without the new columns as not agreed, with no normal price" - passed
- AC4: test/order-line-prices.test.ts "keeps the three values of a line when the product price and the list price change later" - passed
- AC5: test/invoices.test.ts "marks an agreed line with its normal price and leaves the other line as it is" - passed
- AC6: test/invoices.test.ts "prints the label of an agreed line, and no label for an older line" - passed
- AC7: test/invoices.test.ts "leaves an older line unmarked, so its table of lines is the golden copy" - passed
- AC8: invoice-service/test_server.py "test_plain_order_renders_as_before" (golden copy of the printable invoice) - passed
- AC9: the existing invoice tests in test/invoices.test.ts, unchanged - passed
- AC10: invoice-service/test_server.py "test_refuses_bad_agreed_price_facts" and "test_plain_order_renders_as_before" - passed
- AC11: test/invoices.test.ts "leaves an older line unmarked, so its table of lines is the golden copy" - passed

Manual checks: none. Not verified: how the label looks in a browser; the checks compare the text and HTML, not the screen.

## Risk and rollback

The migration is forward only and changes `order_lines` on a live table. The new column with a constant default is added without a rewrite of the table, and the check holds for all existing rows. Rollback means reverting the code; the new columns stay in place, unused. The migration must not run before the change that takes number 009 has merged; migration 009 is in the tree already. Lines added before this migration carry no normal price and are never labelled.

## Out of scope

Discounts on the whole order, changes to how prices are chosen, totals, tax and shipping, the order page, the order CSV export and the payment flow. Labelling of lines added before the migration, and backfilling their normal price.
