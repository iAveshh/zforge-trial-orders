# End to end check

Requests were sent as the try-out admin to an empty database. R3-A to R3-F are products made for this review; the second warehouse is `east`.

1. **Pass.** `GET /api/products`: R3-A with stock 10, placed orders of 3 and 4 and drafts showed available 3. Cancelled and shipped orders were not subtracted.
2. **Pass.** `GET /products`: the Available column showed 2, -1, 6, 7, 12, 12, the same as the API. The page was checked as HTML with a session. `review-e2e-1.png` shows only the sign-in page, because the screenshot command sends no session.
3. **Pass.** `POST /api/orders/2/place`: 409 `not_enough_stock`, "3 available, 4 needed". The order stayed a draft with no delivery date, warehouse or e-mail.
4. **Pass.** `POST /api/orders/7/place`: 8 pieces with 7 in Main and 3 in east answered 409, "at most 7 free in one warehouse, 8 needed". An order of two products held in different warehouses was not tried live; a passing test covers it.
5. **Pass.** `POST /api/orders/8/place`: lines of 2 and 1 went to `east`. The next order went to Main, as east had nothing free.
6. **Pass.** 5 orders of 2 placed at once for 7 pieces: 3 answered 200, 2 answered 409, and 1 piece stayed available. The verdict rests on the passing test for two orders at the same moment.
7. **Pass.** `POST /api/orders/1/cancel`: available went from 3 to 6, and the order refused before was then placed.
8. **Pass.** `POST /api/orders/2/ship`, sent in the burst below: stock went from 6 to 2, available was 2 before and after.
9. **Pass.** `POST /api/transfers`: moving 3 with 2 free answered 409, and the counts did not change. The form on the warehouse page also answered 409 for reserved pieces.
10. **Pass.** `POST /api/products/2/stock`: a count of 1 with 5 reserved answered 200, and available was -1.
11. **Pass.** `POST /api/orders/6/place`: in that state an order of 2 answered 409, "0 available, 2 needed".

## Under load

60 requests at once (placings naming two products in opposite line order, transfers, a shipment, product lists): 13 answered 200 and 47 answered 409, with no 5xx and no timeout; the slowest took 129 ms. The numbers read back afterwards were right. All 12 transfers were refused, 6 of them because they started from an empty warehouse, so a transfer racing a placing is shown by the passing test, not by this burst.

## Changes merged in since the last verification

The specs of issue-132, issue-133, issue-139 and issue-143 were read; no clash was found. `POST /api/products/scan` (issue-143) answers with `available`, and it showed the right number for a product with reserved pieces.
