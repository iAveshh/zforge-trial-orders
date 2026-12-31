# End to end review: the warehouse of an order (issue-238)

The app ran at http://127.0.0.1:3000. Four live requests were sent with the review sessions from the app log. This change has no page, so no screenshot was taken.

## Live checks

1. **Criterion 2, pass.** Admin session, `GET /api/orders/999999/warehouse`: 404 `not_found`, message "Order not found". The same session on `GET /api/orders/999999` gives the same body.
2. **Criterion 4, pass.** Customer session, `GET /api/orders/999999/warehouse`: 403 `not_allowed`, refused before the handler runs. The own-order case is covered by a test.
3. **Criterion 2 with the staff session, pass.** `GET /api/orders/999999/warehouse`: 404 `not_found`, the same as the admin answer.
4. **Criterion 2 comparison, pass.** `GET /api/orders/999999`: 404 `not_found`, the baseline for the comparison above.

The review database had no orders, so the 200 answer for a placed order was not sent live. Criteria 1 and 3 rest on the tests named below.

## Criteria

- **Criterion 1 (200 with the warehouse fields): pass by test.** `test/order-warehouse-read.test.ts`, "answers the warehouse of a placed order to an admin account, with exactly five keys". The answer has one extra field, `hours`. See the decision d-hours.
- **Criterion 2 (unknown order gets the same 404): pass, live and by test.** See checks 1, 3 and 4.
- **Criterion 3 (admin and staff get the answer): pass by test.** "answers a staff account the same warehouse for a placed order".
- **Criterion 4 (customer gets 403 `not_allowed`): pass, live and by test.** See check 2, and "refuses a customer account with 403 not_allowed, also for its own order".
- **Criterion 5 (docs row): pass by test.** "has an Orders row for the call that names its 404 and 403 answers"; `docs/api.md:188`.

Passed: 4. Failed: 0.
