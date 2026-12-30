# End to end checks

The app at http://127.0.0.1:3000 was running. Requests used the review sign-in cookies from the app log (admin, staff, customer).

| # | Criterion | Result | Evidence |
|---|-----------|--------|----------|
| 1 | Note heading and form on the customer page | pass | GET /customers/1 as admin: `<h2>Note</h2>` and a form to /customers/1/note |
| 2 | Note over 500 characters refused, nothing saved | pass | POST /customers/1/note with 600 characters: 400 "Note is too long (at most 500 characters)"; next GET shows No note |
| 3 | Empty or spaces-only note removes the note | pass | POST with spaces only: 303; GET /customers/1 shows No note |
| 4 | No note shown for a customer without a note | pass | GET /customers/1 after the blank save shows No note |
| 5 | Markup shown as plain text | pass | Note `<b>bold</b>` saved; page shows `&lt;b&gt;bold&lt;/b&gt;` as text |
| 6 | Customer account never sees the note | pass | Customer account: GET /customers/1 and POST note answer 403; GET /orders, /api/orders, /api/orders.csv, /api/me answer 200 without the note |
| 7 | List, CSV, JSON answers and import leave the note out | pass | GET /api/customers (no note key); GET /customers (no note text); customer orders CSV has no note. Import checked by reading src/customers/import.ts |

Load: 20 note writes sent at once (`review burst`): all 303, slowest 71 ms, ready URL 31 ms before and 26 ms during.

Screenshot `review-e2e-1.png` shows the sign-in page, because the screenshot command sends no session cookie. The page checks above were made with `review http` instead.
