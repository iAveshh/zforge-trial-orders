# End to end review, issue-107 (PR 117)

App: http://127.0.0.1:3000 (started by zforge; ready at /health). Uses: api, browser. Sessions: admin Cookie from zforge-work/e2e/app.log, sent with review http only.

## Requests sent (review http, api)

1. GET /customers (admin): 200. Header cells Name, Short, Email, Address. Short cell for "Review customer" is RC. pass (criteria 1, 2, 7).
2. GET /api/customers (admin): 200. No `short` key in any customer. pass (criterion 8).
3. POST /api/customers "Harbour Hardware": 201, id 2. pass (setup).
4. POST /api/customers "!!!": 201, id 3. pass (setup).
5. POST /api/customers "<i>Ann</i> & \"Co\"": 201, id 4. pass (setup).
6. POST /api/customers "Hot Hub": 201, id 5. pass (setup).
7. GET /customers after the new rows: 200.
   - "!!!" (id 3): Short cell empty, page renders. pass (criterion 5).
   - "Harbour Hardware" (id 2): HH. pass (criteria 2, 3).
   - "Hot Hub" (id 5): HH, same as Harbour Hardware. pass (criterion 4).
   - "<i>Ann</i> & "Co"" (id 4): name escaped as &lt;i&gt;Ann&lt;/i&gt; &amp; &quot;Co&quot;; Short cell IAIC, capitals only. pass (criterion 6).
8. GET /customers/1 (admin): 200. Save price list form renders. pass (criterion 7).

## Browser (review screenshot)

- /customers, saved as review-e2e-1.png: fail. The browser was not signed in and the screenshot shows the Sign in page, so it does not show the customers table. The screenshot command takes no session, so this check is not used as evidence. The API checks above cover the same page signed in. This is not a defect of the change.

## Result

Criteria 1 to 9 are each checked through the API requests above or the trusted test results. The one browser check did not run signed in and is recorded as a fail for that reason only.
