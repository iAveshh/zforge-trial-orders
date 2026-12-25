# End to end review: issue-90 (Lines column)

App: http://127.0.0.1:3000 (ready, started by zforge). Checked with `review http` (api) only, as the requests were the reliable check; `review screenshot` was taken but shows the sign-in page, because the browser has no session, so it does not show the list.

Test data: in the review database (thrown away after the run) I created two products (RV-1 at 1.00, RV-2 at 2.00), an order #1 for customer 1 with lines qty 2 and qty 5, and an empty order #2 for customer 1.

Criterion by criterion:

1. Header `Lines` on the list. PASS. GET /orders as admin and as customer: `<th class="number">Lines</th>` present.
2. Count is the number of lines, not the quantity sum. PASS. Order #1 (qty 2 and 5) shows Lines 2 for admin and customer.
3. Order with no lines shows 0. PASS. Order #2 shows Lines 0 for admin and customer.
4. Right-aligned, `class="number"`. PASS. Served HTML has `th.number` and `td.number`; the page CSS sets `text-align: right` for both.
5. Customer sees the same column for own orders. PASS. GET /orders as customer 1 shows the Lines header and only its own orders (#1 = 2, #2 = 0).
6. Tests. Not an end to end check. Trusted test-result.json: exit code 0 for `bash scripts/test.sh && npm run build`; test-output.txt: 1301 tests passed.

Evidence files: `review-e2e-1.png` (sign-in page, not the list; not used as evidence for a criterion).
