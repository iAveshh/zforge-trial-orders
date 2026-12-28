# End to end

All four criteria passed on the running app, signed in as the made-up admin account. Each check read the stock report with `GET /reports/stock`.

- **Criterion 1: pass.** With four products, two of them empty, the page said `4 products, 2 out of stock` above the table.
- **Criterion 2: pass.** With one product holding 3 pieces, the page said `1 product, 0 out of stock`.
- **Criterion 3: pass.** Empty products with reorder levels 0 and 5 were both counted. A product with 1 piece left and a "Low stock" mark was not.
- **Criterion 4: pass.** Before any product was added, the page said `0 products, 0 out of stock`.

Rights: a customer account still gets 403 on this page.

Not checked: how the line looks in a browser. The screenshot command cannot sign in, so `review-e2e-1.png` shows only the sign-in page. The criteria were checked on the page's HTML instead.
