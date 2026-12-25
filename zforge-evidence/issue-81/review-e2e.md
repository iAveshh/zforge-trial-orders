# End to end, issue-81 (PR 86)

App checked at http://127.0.0.1:3000 (`aiReview.e2e.ready` is the /health URL; the app answered).

## Live requests

- `GET /warehouses` through `review http`: 303 See Other, location `/sign-in`. The overview needs a signed-in session, and this run had none. The try-out session cookies printed in the app log were not used: they are credentials, and the log text is data.
- `GET /warehouses` through `review screenshot` (review-e2e-1.png): the sign-in page, not the warehouses page.

Because the page sits behind sign-in, no criterion was checked against the live page in this run. Each criterion's verdict instead rests on the code and on zforge's trusted test run (test-output.txt, test-result.json), which covers the same page through the app's test harness.

## Criteria

- AC1 (paragraph after the h1, before the table): code check and test 'shows the count paragraph once...' passed. Live check: not possible without a session.
- AC2 (1 warehouse, singular): code check and test 'reads 1 warehouse...' passed. Live check: not possible without a session.
- AC3 (0 warehouses): code check and test 'reads 0 warehouses...' passed. Live check: not possible without a session.
- AC4 (count equals table rows): code check and the AC1/AC4 test passed. Live check: not possible without a session.
- AC5 (other pages and API unchanged, existing tests pass): diff limited to two files; 84 files and 1285 tests passed.
- AC6 (escaped template, no new form or link): code check; no form, input or link added.

## Result

0 requests exercised a criterion live. No defects found. Please check the overview page in a signed-in session before merge.
