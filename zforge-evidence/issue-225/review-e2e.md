# End-to-end check: internal note on a customer

App: http://127.0.0.1:3000 (running). Sessions: staff and customer accounts from the review log. The browser screenshot was taken without a signed-in session and shows the sign-in page, so it is not evidence; the checks below use the API commands.

## Criteria

- **AC1 (Note heading and form): pass.** `GET /customers/1` as staff answers 200 with `<h2>Note</h2>` and a form posting to `/customers/1/note`.
- **AC2 (500-character limit): pass by test.** Test "refuses a note of 501 characters, says so, and keeps the stored note" passed. Live: a padded note was saved and trimmed. The 501-character case was not sent live.
- **AC3 (empty or spaces-only removes the note): pass.** `POST /customers/1/note` with spaces only answers 303; the next `GET` shows "No note".
- **AC4 (No note when empty): pass.** `GET /customers/1` with no note shows `<p>No note</p>`.
- **AC5 (plain text): pass.** A note of `<b>x</b><script>alert(1)</script>` is shown escaped in the paragraph and in the input value.
- **AC6 (customer never sees the note): pass.** Customer account: `GET /customers/1` 403, `POST /customers/1/note` 403, `GET /orders` and `GET /api/me` show no note. Test "shows the note in no page or answer the customer may reach" passed.
- **AC7 (lists and answers leave it out): pass.** Staff `GET /api/customers` has no note key; staff `GET /customers` does not show the note. Test "shows the note on the customer page and in no other GET answer" passed.
- **Load: pass.** Burst of 20 concurrent staff saves: all 303; ready URL stayed under 40 ms.

## Evidence files

- `review-e2e-1.png`: taken without a signed-in session (sign-in page), not used as proof.
- The request bodies are in `zforge-work/review/data/`.
