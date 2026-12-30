# End to end check: customer note (issue-225)

The app ran at http://127.0.0.1:3000 and was signed in with the admin, staff and customer sessions from its log.

| Criterion | What was sent | Result | Evidence |
|---|---|---|---|
| 1 | GET /customers/1 as admin | pass | Note heading and form present. Screenshot `review-e2e-1.png` shows the sign-in page, because screenshots carry no session. |
| 2 | Not sent live. Checked by test "refuses a note of 501 characters…" | pass (test) | test/customer-note.test.ts |
| 3 | POST /customers/1/note with a blank note as admin, then GET /customers/1 | pass | 303, then "No note" |
| 4 | GET /customers/1 before any note was saved | pass | "No note" |
| 5 | Not sent live (the command refuses `<`). Checked by test "shows markup in the note as text" | pass (test) | test/customer-note.test.ts |
| 6 | GET /customers/1 as customer: 403. GET /orders, /api/me, /api/orders as customer: no note text. | pass | Test "shows the note in no page or answer the customer may reach" also passed |
| 7 | GET /api/customers and GET /customers as admin, with the note saved | pass | No note key in JSON; no note text on the list page |

Load: 40 note saves at once (`review burst`) all answered 303. The ready URL stayed under 65 ms during the burst.

Screenshots `review-e2e-2.png` and `review-e2e-3.png` also show the sign-in page, for the same reason. The browser check of the page layout is not done.
