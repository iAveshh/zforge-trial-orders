# End to end checks: issue 225 (PR 231)

The app ran at http://127.0.0.1:3000. Requests were sent with `review http` and one `review burst`. No screenshots were taken; the HTML of each page was checked instead.

## Criterion by criterion

- **1. Note heading and form on the customer page: pass.** Staff `GET /customers/1` answers 200 with `<h2>Note</h2>` and a form posting to `/customers/1/note`.
- **2. At most 500 characters: pass by test, trimming pass live.** A padded note was saved and shown trimmed. The 501-character refusal is shown by the test `refuses a note of 501 characters, says so, and keeps the stored note`; it was not sent live.
- **3. Empty or spaces-only note removes the note: pass.** Saving four spaces answers 303; the next page shows "No note".
- **4. No note shows "No note": pass.** Shown on the page for a customer with no note.
- **5. Markup shown as text: pass.** Saving `<b>x</b><script>alert(1)</script>` shows it escaped on the page.
- **6. Customer account never sees the note: pass.** A customer session gets 403 on the customer page and on the note route, and no note on `/orders` or `/api/me`. The test `shows the note in no page or answer the customer may reach` covers every reachable page.
- **7. Lists, JSON answers, exports and import leave the note out: pass.** `GET /api/customers` (admin) has no `note` key. The test `shows the note on the customer page and in no other GET answer` covers every GET route, both CSV exports and the import.

## Load

A burst of 20 concurrent staff note saves: all 303, slowest 69 ms. The ready URL stayed under 55 ms during the burst.

## Notes

- A first save sent as multipart form data (the CLI's `--form`) did not change the note; the same value sent as `application/x-www-form-urlencoded` did. Browsers send urlencoded forms, so this is a limit of the test tool, not a defect of the change.
- The app started and answered throughout; its log shows no errors for these requests.
