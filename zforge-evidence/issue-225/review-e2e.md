# End to end: issue-225 (PR 231)

The app did not start this round, so no request was sent and no screenshot was taken. Every criterion was checked by a test and by reading the code.

| # | Criterion | Result | Evidence |
|---|-----------|--------|----------|
| 1 | Note heading and form on the customer page | Checked by test: pass | test/customer-note.test.ts |
| 2 | At most 500 characters; longer refused, nothing saved | Checked by test: pass | test/customer-note.test.ts |
| 3 | Empty or spaces-only note removes it, page shows No note | Checked by test: pass | test/customer-note.test.ts |
| 4 | Customer without a note shows No note | Checked by test: pass | test/customer-note.test.ts |
| 5 | Markup shows as plain text | Checked by test: pass | test/customer-note.test.ts |
| 6 | Customer account never sees the note | Checked by test: pass | test/access-customer.test.ts |
| 7 | List, JSON answers and import leave the note out | Checked by test: pass | test/customer-note.test.ts |

Screenshots: none.
