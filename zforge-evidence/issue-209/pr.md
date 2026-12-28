# Show how many products are out of stock

## Why

The stock report is long. Someone had to count rows by hand to learn how many products cannot be sold at all.

## What changed

The stock report now says above its table how many products it lists and how many are out of stock.

- The line reads like `12 products, 3 out of stock`.
- With one product it says `product`, not `products`.
- A product is out of stock when its Total on the report is 0, whatever its reorder level.
- The table itself is unchanged.

## How verified

The full test suite and the build passed. There are no screenshots, because the page was checked by tests and not opened in a browser. The line adds no controls, so keyboard use is unchanged.

- AC1: Test "counts the products and the out-of-stock ones above the table" - passed
- AC2: Test "says product for one, and counts a zero Total as out of stock at any reorder level" - passed
- AC3: Test "says product for one, and counts a zero Total as out of stock at any reorder level" - passed
- AC4: Test "has headers and no body rows when there are no products (AC10)" - passed

## Risk and rollback

- The risk is low: the page only reads data and gains one line of text.
- **Not checked:** how the line looks in a browser or with a screen reader. It is a plain paragraph, marked up like the count on the products page.
- **To undo:** revert the change. No data needs restoring.

## Out of scope

The products page, the overview and the API. Filtering or highlighting out-of-stock rows.
