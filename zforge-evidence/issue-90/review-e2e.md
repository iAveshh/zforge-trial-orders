# End to end check: issue-90 (order list Lines column)

The app ran at http://127.0.0.1:3000 (the `aiReview.e2e.ready` address). I exercised it with `review http` using the try-out session cookies in `zforge-work/e2e/app.log`. I created one product (id 1), one order with two lines (quantities 2 and 5, so count 2, sum 7) and one order with no lines in the throwaway database.

- AC1 (Lines header): pass. `GET /orders` as admin, staff and customer returns `<th class="number">Lines</th>` between Delivery and Total.
- AC2 (count, not sum): pass. Order #1 (two lines, quantities 2 and 5) shows Lines `2`, not `7`.
- AC3 (zero): pass. Order #2 (no lines) shows Lines `0`.
- AC4 (right-aligned): pass. The header and cells carry `class="number"`; the page CSS right-aligns `td.number, th.number`.
- AC5 (customer view): pass. `GET /orders` as the customer (customer 1) shows the Lines column with `2` for #1 and `0` for #2, and no New order link.
- AC6 (tests): not an end to end check. Covered by the trusted test run (`zforge-evidence/issue-90/test-output.txt`, exit 0; 1301 tests passed).

Screenshot: `review-e2e-1.png` was taken with `review screenshot /orders 1`. The browser was not signed in, so the image shows the sign-in page, not the order list. The HTTP checks above are the evidence for AC1 to AC5.

Requests sent: GET /orders (x3), GET /api/products, POST /api/products, POST /api/orders (x2), POST /api/orders/1/lines (x2), and one screenshot.
