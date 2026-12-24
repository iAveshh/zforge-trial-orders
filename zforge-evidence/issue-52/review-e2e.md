# End to end checks: issue-52 (PR 56)

The app ran at http://127.0.0.1:3000 (ready check passed). Checks were sent with `review http` only. No browser screenshots were taken: no acceptance criterion depends on the page.

Test data created through the API: customer 1, product 1 (stock 10), orders 1 and 2 (the database was empty at the start).

| Criterion | Check | Result |
|---|---|---|
| 1 | Placed order 1 (`POST /api/orders/1/place`, 200); `GET /api/emails` gave one waiting e-mail for order 1 to the customer's address | pass |
| 2 | Shipped order 1 (`POST /api/orders/1/ship`, 200); one further e-mail with carrier and tracking code in the body | pass |
| 3 | Refused ship of cancelled order 2 (`POST /api/orders/2/ship`, 409 `wrong_status`): no e-mail added. The forced e-mail-failure rollback cannot be triggered over HTTP; covered by the tests in `test/emails.test.ts` (passing in `test-output.txt`) and by the transaction code | pass (partly by tests) |
| 4 | Cancelled order 2 (200): no e-mail added. Added a line to draft order 1 (201) before placing: no e-mail | pass |
| 5 | `GET /api/emails` returns 200 with `{"emails": [...]}` | pass |
| 6 | Item keys: `id`, `orderId`, `to`, `subject`, `body`, `status` | pass |
| 7 | After three saves the ids came back 3, 2, 1 | pass |
| 8 | `GET /api/emails` on the empty database returned `{"emails":[]}` | pass |

Also observed: `GET /api/emails` needs no credentials and returns the stored addresses and message text. This is raised as a decision (`d-2`), not a failure.

Evidence: the request responses above; no screenshot files.
