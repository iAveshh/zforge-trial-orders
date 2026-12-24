# End to end review: issue-54 (PR 59)

The app was running at http://127.0.0.1:3000 (`aiReview.e2e.use`: api, browser). Setup through the API: customer 1, product 1 (REVIEW-1), order 1 with 5 units of product 1, placed (this queues e-mail 1 with status `waiting`), and a second draft order 2 with no e-mails.

The app has no way to set an e-mail to `sent` or `failed` (there is no sender yet), so the resend success paths and the Resend button for `sent`/`failed` could not be exercised live. They are checked by the trusted test run and by reading the code.

## Criteria

| # | Check | Result | Evidence |
|---|---|---|---|
| 1 | Order page lists the order's e-mails, oldest first; "No e-mails" when none | pass | `GET /orders/1` lists the e-mail (`review-e2e-1.png`); `GET /orders/2` shows "No e-mails" |
| 2 | Only this order's e-mails are listed | pass | `GET /orders/2` has none while `/orders/1` lists its own |
| 3 | Resend button only for `sent`/`failed` | pass (waiting part live) | `GET /orders/1`: the `waiting` e-mail has no form. The `sent`/`failed` button is covered by test/order-emails.test.ts (trusted run passed) |
| 4 | API resend of `sent`/`failed` answers 200, status `waiting` | not exercised live | covered by test/emails.test.ts (trusted run passed); no `sent`/`failed` row via the app |
| 5 | API resend of `waiting` answers 409 `wrong_status`, unchanged | pass | `POST /api/emails/1/resend` → HTTP 409 `wrong_status`; the page still shows `waiting` |
| 6 | API resend of a missing e-mail answers 404 `not_found` | pass | `POST /api/emails/999999/resend` → HTTP 404 `not_found` |
| 7 | Button resends, redirects to the order, shows `waiting` | partly live | `POST /emails/1/resend` (waiting) → 409 error page "E-mail is waiting and needs no resend". Success redirect covered by test/order-emails.test.ts |
| 8 | Subject and body unchanged by a resend | not exercised live | covered by test/emails.test.ts (trusted run passed) |
| 9 | Migration accepts `sent`/`failed`, refuses others | not exercised live | covered by test/emails.test.ts (trusted run passed) |
| 10 | `GET /api/emails` keeps its fields | pass | `GET /api/emails` → keys `id`, `orderId`, `to`, `subject`, `body`, `status` |

Screenshots: `review-e2e-1.png` (order page of order 1, with its e-mail and no Resend button).

Result: 6 checks passed live, 0 failed. Four criteria (4, 7 success path, 8, 9) rest on the trusted test run, which passed.
