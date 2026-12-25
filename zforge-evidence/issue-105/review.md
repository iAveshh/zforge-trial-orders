# Review of issue-105 (only admins cancel a placed order)

## Spec compliance

- AC1 and AC11: `cancelOrder` in `src/orders/store.ts` reads the status after `lockOrder` and throws `AppError(403, 'not_allowed')` when the viewer is `staff` and the status is `placed`. This runs before the invoice check. Test: `test/cancel-rights.test.ts` (criteria 1 and 11). Passed.
- AC2: the form route `POST /orders/:id/cancel` shares the `action` helper and therefore the same check. Test: criterion 2. Passed.
- AC3 and AC7: `actions(order, mayCancelPlaced)` in `src/orders/pages.ts` shows "Cancel order" for a placed order only when `mayCancelPlaced` is set. The route passes `account?.role === 'admin'`. Tests: criteria 3 and 7. Passed.
- AC4 and AC5: a draft still shows the button for staff and cancels with 200. Tests: criteria 4 and 5. Passed.
- AC6: admins cancel drafts and placed orders with 200. Test: criterion 6. Passed.
- AC8: the customer refusal is unchanged. The `action` helper does not set `customerAllowed`, so the router refuses customers. Test: criterion 8. Passed.
- AC9 and AC10: invoiced returns 409 `invoiced`, and a staff cancel of a shipped order returns 409 `wrong_status` (`canMove` is the same check as before). Tests: criteria 9 and 10. Passed.
- AC12: `test/cancel-rights.test.ts` has one test per criterion 1 to 11. `bash scripts/test.sh` ran 1306 of 1306 tests passing (`test-result.json` exitCode 0). `npm run build` exited 0.
- Docs: the `docs/api.md` cancel row and the README rules line say that staff cancel drafts only. Both match the code.

## Correctness and quality

- `checkMove` was replaced by `lockOrder` plus `canMove` with the same error text. Behaviour for other callers is unchanged.
- Existing tests that cancelled a placed order with a staff session now use `adminSession` (in `test/helpers/app.ts`). That keeps their intent. No test was removed or weakened.
- No dead code and no unrelated changes in `src/`. The diff touches only the files the spec names, plus the evidence folder.

## Clashes with merged changes (issue-88, 89, 90, 91, 95, 96, 101, 102, 103, 104, 106)

- No clash found. The other tickets change the `/orders` list (`ordersPage`), the summary, the CSV, the totals, the logging and the discount code. This change only touches `orderPage` and the cancel path.
- `orderPage` gets a new parameter. The issue-96 work also touches the order page, but the build and every caller compile, so the merged signature is consistent.
- The helper name `adminSession` and the account e-mail pattern in the tests do not collide with other specs.
- The README and `docs/api.md` edits touch different lines from the issue-102 and issue-96 edits.

## Findings

1. Nit, open (not fixed): `cancelOrder(pool, id, viewer: Role | undefined)` refuses only `staff`. An `undefined` or `customer` viewer passes the role check. Callers rely on the route refusing customers first (the `action` helper), so there is no hole today. A future caller that passes no role would bypass the staff rule. The spec states this rule, so it is left as is. Resolution: open.

No other findings.
