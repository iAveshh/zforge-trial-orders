# End to end review: issue-94 (PR 125)

The app ran at http://127.0.0.1:3000 (the `/health` address was ready). Requests went through `review http`, signed in with the staff-run review cookies from `app.log`. The review database is throwaway; for these checks I added customers `Miller & Sons`, `Ann Mill`, `Smith`, `100% Pure`, `a_b Ltd`, `axb Ltd` and `Review customer` (customer 1) with one draft order each, and a customer account for Ann Mill (not used for a request, because its session cookie was hidden in the response).

## Limits

- `review screenshot` sends no session cookie, so the browser saw the sign-in page (`review-e2e-1.png`). The signed-in page was therefore checked by the HTTP responses, not by the picture.
- The tool refuses `&`, so a request with two query parameters (a sort with a search, or a repeated `customer`) could not be sent. AC6 and AC8 rest on the rendered links, the code and the trusted test run, as stated in findings.json.

## Results

| # | Criterion | Request | Result |
|---|---|---|---|
| 1 | AC1 | GET /orders?customer=mill (staff) | pass: only #2 Ann Mill and #1 Miller & Sons |
| 2 | AC2 | GET /orders?customer=MILL (staff) | pass: same two rows |
| 3 | AC3 | list responses above | pass: GET form, input name=customer, value kept |
| 4 | AC4 | GET /orders?customer=%20%20 | pass: all six orders |
| 5 | AC5 | GET /orders?customer=a_b | pass: only #4 a_b Ltd, not axb Ltd |
| 5 | AC5 | GET /orders?customer=100%25 | pass: only #6 100% Pure |
| 6 | AC6 | sort links in the list responses | pass: links carry customer=... (combined request not sendable) |
| 7 | AC7 | review-customer GET /orders?customer=mill | pass: no rows of other customers |
| 7 | AC7 | review-customer GET /orders?customer=Review | pass: only #7 own order; field shows Review |
| 8 | AC8 | repeated parameter | not sent (tool refuses &); unit test passed in trusted run |
| 9 | AC9 | GET /api/orders?customer=mill and GET /api/orders.csv?customer=mill | pass: all seven orders in both |
| - | browser | screenshot /orders?customer=mill | not usable: sign-in page (no cookie) |

Passed: 10. Failed: 0.
