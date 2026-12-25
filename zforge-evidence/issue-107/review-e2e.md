# End to end: issue-107 (PR 117)

App: http://127.0.0.1:3000 (started by zforge; the app log shows it running). Requests were sent with `review http` using the admin session cookie from `zforge-work/e2e/app.log`. Test customers were added through `POST /api/customers` in the review database (thrown away after the run): ids 2 (Harbour Hardware), 3 (Hot Hub), 4 (!!!), 5 (<i>Ann</i> & "Co").

- AC1 (header order Name, Short, Email, Address): pass. `GET /customers` 200; thead is Name, Short, Email, Address.
- AC2 (Short cell = shortCode(name)): pass. Rows: Review customer=RC, Harbour Hardware=HH, Hot Hub=HH, <i>Ann</i> & "Co"=IAIC, !!!=empty.
- AC3 (Harbour Hardware shows HH): pass. Row of /customers/2 shows HH.
- AC4 (same code for two customers): pass. Harbour Hardware and Hot Hub both show HH.
- AC5 (empty Short cell, page renders): pass. "!!!" row shows an empty cell; page 200.
- AC6 (markup escaped in Short cell): pass. Name rendered as &lt;i&gt;Ann&lt;/i&gt; &amp; &quot;Co&quot;; Short cell IAIC, capitals only.
- AC7 (other cells, add form and price-list form unchanged): pass. Name, email and address cells present; `GET /customers/1` 200 shows the "Save price list" form; add-customer form present.
- AC8 (GET /api/customers unchanged): pass. `GET /api/customers` 200, no short key.
- AC9 (test and build pass): checked from the trusted run, not from the app. test-result.json exit 0 for `bash scripts/test.sh && npm run build`.

Screenshots: `review-e2e-1.png` and `review-e2e-2.png` were taken with the browser, but the browser was not signed in, so both show the sign-in page, not the customers table. They are not evidence for the criteria. The checks above come from the API responses.

Command: none set in `zforge.yaml`.
