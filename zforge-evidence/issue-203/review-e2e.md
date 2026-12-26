# End to end

Checked over HTTP on the running app, with the try-out staff and customer sessions. Test data made through the API: invoice 1 (two products, quantities 5 and 7) and invoice 2 (one product, quantity 1), both of customer 1.

- AC1: pass. `GET /invoices/1` as staff: 200, exactly one count line, `12 pieces`, directly above the table of products.
- AC2: pass. `GET /invoices/2` as staff and as the customer: 200, the line reads `1 piece`.
- AC3: pass. `GET /invoices/1` as the customer who owns it: 200, the same line `12 pieces` in the same place.

Also checked: `GET /invoices/1/print` answers 200 and has no count line, so the printable invoice stays as the spec asks.

No screenshot: `review screenshot /invoices/1 1` stopped with a usage error because no Playwright install was configured (`--playwright` or `ZFORGE_PLAYWRIGHT_DIR`). The page's look in a browser was not checked; the results above come from the returned HTML.
