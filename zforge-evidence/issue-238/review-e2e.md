# End-to-end review, issue-238

The app answered at http://127.0.0.1:3000. Its log says the review sign-in sessions could not be created in this run ("No try-out sessions"), so no signed-in request was sent. The signed-in checks of criteria 1 to 4 rest on tests in the trusted run, not on the app.

## Requests sent

- `GET /health`: pass. Answers 200 with database and invoice service `ok`.
- `GET /api/orders/999999/warehouse` with no session: pass as a gate check. Answers 401 `sign_in_required`. This does not show the 404 or the 403 that the criteria ask for.
- `GET /api/orders/999999` with no session: pass as a gate check. Answers 401 `sign_in_required`, the same gate.

## Criteria

1. Warehouse of a placed order, 200 with four fields: pass by test (`answers the warehouse of a placed order to an admin account, with exactly four keys`). Not tried live.
2. Unknown order, same 404 as the order: pass by test (`answers an unknown order with the same error as GET /api/orders/:id`). Not tried live.
3. Staff gets the same answer: pass by test (`answers a staff account the same warehouse for a placed order`). Not tried live.
4. Customer gets 403 `not_allowed`: pass by test (`refuses a customer account with 403 not_allowed, also for its own order`). Not tried live with a customer session.
5. `docs/api.md` lists the call: pass by test (`has an Orders row for the call that names its 404 and 403 answers`), and the row is in the diff at docs/api.md:188.

No screenshots were taken: the change has no web page.
