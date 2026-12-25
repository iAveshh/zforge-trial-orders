# Only admins cancel a placed order

## Why

A placed order was cancelled by mistake, and the customer then waited for it. Staff and admins could both cancel a placed order, so the rule that protects placed orders depended on who clicked. This change limits the cancel of a placed order to admins. Staff can still cancel a draft.

## What changed

- The cancel check lives in the store. `cancelOrder` takes the viewer's role. Inside its transaction, after the order row is locked, it refuses a staff cancel of a placed order with 403 `not_allowed`. The check runs before the invoice check, so a staff cancel of an invoiced placed order gets 403, not 409 `invoiced`.
- The API route and the form route for cancel both pass the viewer's role, so both get the same rule.
- The order page shows the "Cancel order" button for a placed order only to admins. Staff still see it on a draft.
- Staff cancelling a shipped order still gets 409 `wrong_status`. Admins and customers keep their answers as before.
- The API reference (cancel rows) and the README rules line now say that staff cancel drafts only.
- Existing tests that cancel a placed order now use an admin session. A new test file covers the rule for each acceptance criterion.

## How verified

- AC1: test/cancel-rights.test.ts "criterion 1: staff API cancel of a placed order is refused 403 not_allowed and changes nothing" - passed
- AC2: test/cancel-rights.test.ts "criterion 2: staff form cancel of a placed order is refused 403 not_allowed and changes nothing" - passed
- AC3: test/cancel-rights.test.ts "criterion 3: staff order page of a placed order has no cancel form" - passed
- AC4: test/cancel-rights.test.ts "criterion 4: staff order page of a draft has the Cancel order button, and the form cancels the draft" - passed
- AC5: test/cancel-rights.test.ts "criterion 5: staff API cancel of a draft is 200 and cancels it" - passed
- AC6: test/cancel-rights.test.ts "criterion 6: admin API cancel of a draft and of a placed order is 200 and cancels both" - passed
- AC7: test/cancel-rights.test.ts "criterion 7: admin order page of a placed order has the Cancel order button" - passed
- AC8: test/cancel-rights.test.ts "criterion 8: customer cancel of a placed order is refused 403 not_allowed, as before" - passed
- AC9: test/cancel-rights.test.ts "criterion 9: admin cancel of an invoiced order is 409 invoiced" - passed
- AC10: test/cancel-rights.test.ts "criterion 10: staff cancel of a shipped order is 409 wrong_status" - passed
- AC11: test/cancel-rights.test.ts "criterion 11: staff cancel of an invoiced placed order is 403 not_allowed, not 409" - passed
- AC12: test/cancel-rights.test.ts covers criteria 1 to 11; `bash scripts/test.sh` (type check and all tests) and `npm run build` both pass - passed

Manual checks: a read of the diff against the base branch for spec compliance, correctness and dead code, and a security read of the same diff (access control, injection, secrets, dependencies). The reviewer subagent approved the change at the pre-done checkpoint.

Not verified: a browser walk-through of the order page with a real staff account. The page check is covered by the rendered-HTML tests only.

## Risk and rollback

- Risk: a staff member who used to cancel a placed order now gets 403 and must ask an admin. This is the intended change.
- Risk: a concurrent place or ship could in principle race a cancel. The status is read after the row lock in the same transaction, so the check cannot be passed by a racing request.
- Rollback: revert the commit. There is no schema change and no data migration.

## Out of scope

- Asking for a reason when an order is cancelled.
- Any change to who may place, ship, invoice or return an order.
- Any change to customer access; customers keep their 403.
- Any change to the rights rules beyond the cancel action.
