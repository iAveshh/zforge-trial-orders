# End to end review: issue-239 (PR 243)

The app answered at http://127.0.0.1:3000. Its log (`zforge-work/e2e/app.log`) says that no sign-in session was made for this run ("No try-out sessions: sign in is not possible in this run"). So no request below was signed in, and no admin, staff or customer session could be used to try the change live.

## Requests sent (unsigned)

1. `GET /health`: pass. Answers 200 with database and invoice service ok.
2. `PUT /api/warehouses/1` with a valid body and no session: pass. Answers 401 `sign_in_required`, so nothing is written.
3. `GET /api/warehouses/1` with no session: pass. Answers 401 `sign_in_required`.
4. `PUT /api/warehouses/999999` with no session: pass. Answers 401 `sign_in_required`. This is the session gate, not the unknown-id check, so it does not show acceptance criterion 5.
5. `PUT /api/warehouses/1` with `Origin: http://evil.example` and no session: pass. Answers 403 `foreign_origin` before the session check, as the design says for PUT.

## Acceptance criteria (signed-in checks not possible here)

Each criterion is checked by a passing test in `test/warehouse-update.test.ts`, as recorded in `findings.json`:

- Criterion 1, city and phone change, 200 in the GET shape: test "lets an admin change the city and phone, and answers the warehouse as the read does". Pass.
- Criterion 2, same city and phone rules, refused request changes nothing: test "refuses a phone of 41 characters or a phone that is a number, and changes no row". Pass.
- Criterion 3, name ignored: test "ignores a name in the request, and the name stays Main". Pass.
- Criterion 4, staff and customer get 403 not_allowed: tests "refuses a staff account with 403 not_allowed and changes no row" and "refuses a customer account with 403 not_allowed and changes no row". Pass.
- Criterion 5, unknown id gets 404 not_found: test "answers 404 not_found for an unknown id or a malformed id, for an admin". Pass.

Screenshots: none taken. The change has no page; the browser check was not needed for these criteria.
