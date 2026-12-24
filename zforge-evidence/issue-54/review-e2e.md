# End to end: issue-54 (PR 59)

The app ran at http://127.0.0.1:3000 (`review http` and `review screenshot` were used). The database was empty, so the check created a customer, a product, a draft order (order 1), a line, placed it (which queues e-mail 1, status `waiting`), and created a second draft order (order 2) with no e-mails.

## Exercised live

| Criterion | Request or page | Result | Evidence |
|---|---|---|---|
| 1 | GET /orders/1 | pass: the e-mail is listed with subject, recipient and status | review-e2e-1.png |
| 1 | GET /orders/2 | pass: "No e-mails" | review-e2e-2.png |
| 2 | GET /orders/2 and /orders/1 | pass: order 2 lists none; order 1 lists only its own e-mail | review-e2e-1.png, review-e2e-2.png |
| 3 | GET /orders/1 | pass for a waiting e-mail: no Resend button | review-e2e-1.png |
| 5 | POST /api/emails/1/resend | pass: 409 wrong_status; GET /api/emails still shows `waiting` | command output |
| 6 | POST /api/emails/999999/resend | pass: 404 not_found | command output |
| 10 | GET /api/emails | pass: same keys as before, status `waiting` | command output |
| 5 (form) | POST /emails/1/resend | pass: 409 error page "E-mail is waiting and needs no resend" | command output |

## Covered by the trusted test run, not live

No e-mail can reach `sent` or `failed` through the app (there is no sender), so these could not be exercised live. Each is covered by a test that sends the request to the app under test, and the trusted run passed (`test-result.json` exit 0):

- AC3, Resend button on `sent` and `failed`: test/order-emails.test.ts 'gives a Resend button only to sent and failed e-mails'.
- AC4, 200 and status `waiting` after a resend: test/emails.test.ts 'resends a sent e-mail' and 'resends a failed e-mail'.
- AC7, redirect after a resend from the page: test/order-emails.test.ts 'resends a failed e-mail from the page'.
- AC8, subject and body unchanged: test/emails.test.ts 'resends a sent e-mail'.
- AC9, the migration check: test/emails.test.ts 'stores a new e-mail as waiting and accepts sent and failed, but refuses any other status'.

## Totals

8 live checks passed and none failed (the table above). Criteria 4, 7, 8 and 9 rest on the trusted test run, as listed above; they are not counted here.
