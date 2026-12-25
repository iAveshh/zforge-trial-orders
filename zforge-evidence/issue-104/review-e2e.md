# End to end, round 2 (issue-104, PR 119)

The app was running at http://127.0.0.1:3000 (`aiReview.e2e.ready` is `/health`, which answered 200). Its log (`zforge-work/e2e/app.log`) shows that sign-in was not possible in this run: the review sign-in failed with `wrong_credentials` and the log says "No try-out sessions: sign in is not possible in this run". No signed-in session was available, so requests that need a session could not be sent.

## What was exercised

| Check | Request | Result | Evidence |
|---|---|---|---|
| App is up (AC context) | `review http GET /health` | 200, `{"status":"ok","database":"ok","invoiceService":"ok"}` | pass |
| Export endpoint is guarded (AC 2 to 4 context) | `review http GET /api/orders.csv` (no session) | 401 `sign_in_required`; no CSV body, no CSV headers | pass (expected auth gate) |
| Sign-in page renders (browser use) | `review screenshot /sign-in 1` | page renders with the sign-in form | review-e2e-1.png |

## Per criterion

1. Package used, own code removed: static check (grep of the repository, not a request). `src/orders/csv.ts:1` imports `csv-stringify/sync`; no `csvField` or `csvLine` in `src/` or `test/`. Pass, by reading the code.
2. Endpoint body byte-identical for the vectors: not checked live (no session). Checked by the test `golden bytes` in `test/orders-csv.test.ts`, which passed in `test-output.txt`. Not run live here.
3. Content type and content-disposition: not seen live with a 200 (no session). Code at `src/orders/routes.ts:76-77` and `src/app.ts:106`, and the test `is sent as an attachment named orders.csv`, passed.
4. Ownership: not checked live (no session). `test/access-ownership.test.ts` passed, 7 tests, and is unchanged.
5. Pinned dependency and recorded facts: static check of `package.json` and `package-lock.json`. Node 22 support is not declared by the package; see f-1. Unverified.
6. `npm run build` and `bash scripts/test.sh`: recorded in `zforge-evidence/issue-104/test-result.json` (exit 0) and `test-output.txt`. Not re-run in this stage.

Failed checks: none. Criteria not checked live: 2, 3 and 4 (signed-in only); they rest on the passing tests above.
