# End to end, issue-99 (pull request 112)

The app was reachable at http://127.0.0.1:3000 (the ready address `/health`). Its sign-in for the review accounts failed in this run: `zforge-work/e2e/app.log` shows `POST /api/sign-in` answered 401 `wrong_credentials` and "No try-out sessions: sign in is not possible in this run." Without a session, the order, invoice and return pages and actions answer 401 `sign_in_required`, so the signed-in acceptance criteria could not be exercised on the running app.

## Requests sent

- `GET /health` (review http): 200, `{"status":"ok","database":"ok","invoiceService":"ok"}`. Pass: the app and its services are up.
- `GET /api/orders` without a session (review http): 401 `sign_in_required`. Pass: the list is not open without sign-in. This is not an acceptance criterion.

## Criteria

- 1 to 9 and 11: not exercised on the running app (sign-in failed, see above). Checked by the passing automated tests in `zforge-evidence/issue-99/test-output.txt` and by reading the code. Verdict `unverified` in findings.json until a person decides or a run with working sessions checks them.
- 10: checked by reading `README.md` and `docs/api.md` in the diff and by `test/docs.test.ts` (passed). Pass, verdict `met`.

No screenshots were taken: the browser checks need a signed-in session, which this run did not have. No file `review-e2e-<n>.png` was written.
