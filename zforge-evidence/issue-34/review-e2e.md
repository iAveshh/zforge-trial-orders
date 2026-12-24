# End to end review: issue-34 (PR 58)

App checked at http://127.0.0.1:3000 with `review http` (api). The app's health check answered 200 with database and invoiceService ok. The `browser` use was not needed: no acceptance criterion is a page, so no screenshot was taken.

Setup in the app: product 1 (WID-1) and customer 1 were created, and the list `Trade` (id 1) was created. The refused requests below saved nothing.

| Criterion | Check | Result |
|---|---|---|
| 1 | POST /api/price-lists {name: "Trade"} | pass: 201, id 1, prices [] |
| 2 | GET /api/price-lists (empty, then with a price) | pass: {"priceLists":[]}, then the list with prices [{productId 1, priceCents 640}] |
| 3 | POST /api/price-lists/1/prices 590, then 640 for the same product | pass: 200 both times; one price, 640 |
| 4 | POST /api/customers/1/price-list {priceListId 1}, then null | pass: 200, priceListId 1, then null |
| 5 | POST and GET /api/customers | pass: priceListId null in both answers |
| 6 | Names: 5, zero byte, "   ", 201+ characters | pass: 400 invalid_input for each; nothing saved |
| 7 | POST name " trade " after "Trade" | pass: 409 name_taken, exact message; list unchanged |
| 8 | Prices 10000001, 1.5, -1 | pass: 400 invalid_input for each; price stays 640 |
| 9 | Unknown product, unknown list, unknown customer, unknown priceListId | pass: 404 not_found for each |

Criteria 10 and 11 were checked without the app: 10 by reading `docs/api.md` against the calls, and 11 from the trusted test run (`test-result.json`, exit 0, 267 tests passed) and the build exit 0.

Screenshots: none taken.

Passed: 9 (criteria 1 to 9). Failed: 0.
