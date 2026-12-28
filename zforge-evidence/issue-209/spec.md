# Show how many products are out of stock (issue-209, #209)

## Problem

The stock report is long. To learn how many products cannot be sold at all, someone counts the rows by hand.

## Goals

- The stock report says above its table how many products it lists.
- The same line says how many of those products have no stock left.
- The wording is right for one product and for many.

## Non-goals

- The products page, the overview and the API.
- Any change to the report's columns, row order or "Low stock" mark.
- Filtering or highlighting the out-of-stock rows.

## Design

One file changes: `src/reports/routes.ts`, in the stock report page.

- Add one paragraph above the table, for example `12 products, 3 out of stock`.
- Mark it up as the products and warehouses pages mark their count: `<p class="count">`. There is no shared plural helper, so choose the word inline, as they do.
- The first number is the number of report rows.
- The second number is the number of rows whose Total is 0. Total is the counted stock summed over all warehouses.
- Say `product` when the first number is 1, otherwise `products`. `out of stock` never changes.
- Both numbers come from the rows the page already has. There is no new query, store change or migration.

Tests go in `test/stock-report.test.ts`: the line's text and position, the singular form, and the empty report.

## Alternatives

- Count in the database with a separate query. Rejected: the page already holds every row, and a second query could disagree with the table.
- Count out of stock from the stock left after reserved pieces. Rejected: the report shows counted stock, so the line would not match its Total column.

## Acceptance criteria

1. The stock report shows above its table the number of products listed and the number out of stock, as `12 products, 3 out of stock`.
2. With exactly one product listed, and it has stock, the line reads `1 product, 0 out of stock`.
3. A product is counted as out of stock exactly when its Total on the report is 0, whatever its reorder level.
4. With no products the line reads `0 products, 0 out of stock`.

## Risks and rollback

The risk is low: the page only reads data, and one line of text is added. To roll back, revert the change. No data needs repair.

## Assumptions

- "No stock left" means the report's Total is 0. This is the row a person would count by hand today.
- Pieces reserved by orders still count as stock, as they do in the Total column.
- A product with no stock recorded in any warehouse is out of stock.

## Open questions

None.
