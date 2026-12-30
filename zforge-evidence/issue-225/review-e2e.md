# End to end: review of issue-225 (PR 231)

The app answered at http://127.0.0.1:3000/health (database and invoice service ok). The review sign-in sessions did not start (app log: "No try-out sessions: sign in is not possible in this run"), so no signed-in check was made. Each criterion is proven by a passing test instead.

## Live checks (unsigned)

- **Health** (`GET /health`): pass. Answers 200 with database and invoice service ok.
- **Customer page** (`GET /customers/1`): pass. Answers 303 to sign-in, so the staff page is closed to visitors without a session.
- **Note form post** (`POST /customers/1/note`): pass. Answers 303 to sign-in; nothing is saved.
- **Burst** (20 unsigned note posts at once): pass. All 303, slowest 26 ms; ready URL slowest 32 ms before, 23 ms during.
- **Screenshot** (`review-e2e-1.png`, the staff customer page as an unsigned visitor): pass. Shows the sign-in page.

## Acceptance criteria

1. Note heading and form on the customer page: pass, by test (customer-note.test.ts, "shows a Note heading and a form that posts to the note route").
2. Note of at most 500 characters, longer one refused and nothing saved: pass, by test ("refuses a note of 501 characters, says so, and keeps the stored note").
3. Empty or spaces-only note removes it and shows "No note": pass, by test ("removes the note when the value is empty", run for spaces only as well).
4. Customer without a note shows "No note": pass, by test ("shows No note for a customer without a note").
5. Markup shown as plain text: pass, by test ("shows markup in the note as text").
6. Customer account never sees the note: pass, by test (access-customer.test.ts, "shows the note in no page or answer the customer may reach").
7. List, CSV, JSON answers and import leave the note out: pass, by test ("shows the note on the customer page and in no other GET answer"). The import is also checked by reading the code.

Failed: none.
