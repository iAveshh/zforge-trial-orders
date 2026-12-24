# End to end review, issue-43 (PR 68)

App at http://127.0.0.1:3000 (ready at /health; started by zforge). Requests sent with `review http` and one `review screenshot`. Test data created in the review: product REV-1 (id 1, Main 30), warehouse North (id 2), warehouse East (id 3, no count).

| Criterion | Check | Result | Evidence |
|---|---|---|---|
| 1 | POST /api/transfers 1->2 qty 10; GET stock: Main 20, North 10 | pass | live response, 201 |
| 2 | 201 body fields and counts after the move | pass | 201 body, from 20 / to 10 |
| 3 | Move 31 from North (10 held) | pass | 409 not_enough_stock; counts unchanged |
| 4 | Same warehouse 1 -> 1 | pass | 400 invalid_input |
| 5 | Quantity given as string "1" | pass | 400 invalid_input |
| 6 | Move 10 into North at 999995 | pass | 400 invalid_input, counts unchanged |
| 7 | Unknown product; unknown from; unknown to | pass | 404 not_found x3, counts unchanged |
| 8 | Move 1 from East (no count) | pass | 409 not_enough_stock, 0 left |
| 9 | Opposite moves 5 and 5, Main <-> North | pass | both 201, total 30 before and after. Sent one after another from the review; simultaneous cases are covered by the test suite (test-output.txt) |
| 10 | docs/api.md | checked by reading the file (not an app page) | Transfers section and error table rows |
| 11 | Existing tests | checked from trusted results | test-output.txt: 524 passed, exit 0 |

Screenshot: review-e2e-1.png (home page, taken for the browser check; no criterion depends on it).

Not exercised: a true simultaneous HTTP race from the review tool (the concurrency case is covered by test/transfers.test.ts).
