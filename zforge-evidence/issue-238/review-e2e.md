# End to end checks: issue-238

The app answered at http://127.0.0.1:3000. Signed-in checks could not run: the sign-in of the review sessions failed in this run (zforge-work/e2e/app.log: "No try-out sessions: sign in is not possible in this run"). So no request carried an admin, staff or customer session.

## Requests sent

- `GET /health`: pass. Answers 200 with database and invoice service ok.
- `GET /api/orders/999999/warehouse` with no session: pass for the sign-in gate. Answers 401 `sign_in_required`. This shows the route is behind sign-in; it does not show the 404 or 403 answers.

## Criteria

1. Warehouse of a placed order, 200 with id, name, city, phone: pass by test. Signed-in check not run.
2. Unknown order, same 404 as the order itself: pass by test. Signed-in check not run.
3. Staff gets the same answer: pass by test. Signed-in check not run.
4. Customer gets 403 not_allowed: pass by test. Signed-in check not run.
5. docs/api.md lists the call in the Orders table: pass by test (docs/api.md:9).

No screenshot was taken: the criteria are API behaviour.
