# End to end checks

The out-of-stock number is wrong when a product's stock is only in a second warehouse. One criterion passed and three failed.

All checks used `GET /reports/stock`, signed in as the review admin. Every answer was 200. No screenshots were taken.

- Criterion 1: **fail**. The line is above the table. It read `2 products, 2 out of stock`, but only one row had Total 0.
- Criterion 2: **fail**. One product had Main 0, North 4, Total 4. The line read `1 product, 1 out of stock`, not `1 product, 0 out of stock`.
- Criterion 3: **fail**. The product with Total 4 was counted as out of stock. The product with Total 0 and reorder level 5 was counted correctly.
- Criterion 4: **pass**. Before any product was added, the line read `0 products, 0 out of stock`.

Setup: added a second warehouse (North), product RV-1 with 4 pieces in North only, then product RV-2 with no stock.
