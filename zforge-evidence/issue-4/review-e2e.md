# End to end review, issue-4 (round 4)

The app ran at http://127.0.0.1:3000 (`aiReview.e2e.use`: api, browser). The database was empty at the start, so I added seven products through the app's own `POST /api/products` (BOLT-M6, NUT-M6, wsh-10, PCT-1 "Coating 100% solids", UND_1, ZZ-9 and TAG-1 "<i>tag</i>"). These match the test data in `test/products-search.test.ts`. All requests went through `review http` or `review screenshot`.

| # | Check | Result | Evidence |
|---|-------|--------|----------|
| 1 | GET /api/products?q=bolt and GET /products?q=bolt | pass | API: only BOLT-M6. Page: one row. review-e2e-1.png |
| 2 | Same products, same array shape as the full list | pass | API body equals BOLT-M6 in GET /api/products |
| 3 | q=BOLT and q=bolt | pass | identical bodies |
| 4 | Search box filled with bolt, shown in browser | pass | markup value="bolt"; review-e2e-1.png |
| 5 | HTML in q and in a product name shown as text | pass | value="&lt;b&gt;bold&lt;/b&gt;"; TAG-1 shown escaped |
| 6 | No q / empty q / spaces-only: all products | pass | API and page with all 7 rows |
| 7 | q=% and q=_ match literally | pass | PCT-1 only; UND_1 only |
| 8 | Price 640 and stock 120 do not match | pass | both return [] |
| 9 | 201 characters and NUL refused, API and page | pass | 400 invalid_input on API; 400 error page on page |
| 10 | Trimming; spaces-only shows all | pass | ?q=%20bolt%20 = ?q=bolt; ?q=%20%20 = all |
| 11 | GET form to /products with q input and Search button | pass | form markup; GET /products?q=bolt filtered |

Not exercised in a browser: a click on the Search button. The form's markup and the URL it produces were checked instead.

Counts: 11 criteria passed, 0 failed.
