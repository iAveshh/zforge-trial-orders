# End to end: issue-27 (PR 57)

App at http://127.0.0.1:3000 (started by zforge; the ready check passed).

The change adds no route or page: the rules, the refund and the tables are reached only through the tests. So the end to end checks below cover the running app and the spec's non-goals. Acceptance criteria 1 to 14 are verified by the trusted test run (`zforge-evidence/issue-27/test-output.txt`, 228 tests passed), with the code read in `findings.json`.

## Checks

1. Criterion 1 and the app's database: `GET /health` returned HTTP 200 with `{"status":"ok","database":"ok","invoiceService":"ok"}`. This shows the database answers; it does not by itself show that migration 005 was applied (the migration tests show that). **Pass.**
2. Spec non-goal (no returns API yet): `GET /api/returns` returned HTTP 404 `not_found`. **Pass.**
3. Home page renders: screenshot `review-e2e-1.png` shows the Overview page with its navigation and counts. **Pass.**

## Acceptance criteria

- Criteria 1 to 15: verdicts and evidence are in `findings.json`. Only criterion 1 has an app check (check 1 above); the rest are checked from the code and the trusted test output, since the change has no route to call.
