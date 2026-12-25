# End to end: issue-82 (PR 84)

App checked at http://127.0.0.1:3000 (`aiReview.e2e.use`: api, browser).

## What was exercised

- `review http GET /warehouses`: 303 See Other, location `/sign-in`. The page was not served.
- `review screenshot /warehouses 1` (review-e2e-1.png): shows the sign-in page, not the warehouses page.

The app log lists signed-in session cookies for the try-out accounts. They were not sent, because the review rules forbid putting tokens in a request. So the warehouses page, the products page and the warehouse page could not be seen running here.

## Criteria

- AC1 (sentence on /warehouses): not checked end to end (sign-in redirect). Checked in code and test: unverified. See findings.json.
- AC2 (sentence between the heading and the table): not checked end to end. Checked in code and test: unverified.
- AC3 (headers and links unchanged): not checked end to end. Checked in code and test: unverified.
- AC4 (sentence absent from /products and /warehouses/<id>): not checked end to end. Checked in code and test: unverified.
- AC5 (test suite and build): from the trusted test-output.txt, the test suite and the build both exited 0. Met.

Evidence files: review-e2e-1.png (sign-in page, not the warehouses page).
