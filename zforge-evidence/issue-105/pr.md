# Only admins cancel a placed order

## Why

A placed order was cancelled by mistake, and the customer then waited for it. Staff may now cancel only draft orders. Admins keep cancelling both drafts and placed orders.

## What changed

- The cancel action refuses a staff cancel of a placed order with 403 `not_allowed`, and the order stays placed. The check runs inside the cancel transaction, after the order row is locked, so a concurrent place or ship cannot get past it. It runs before the invoice check, so a staff cancel of an invoiced placed order gets 403, not 409.
- The order page shows the "Cancel order" button on a placed order to admins only. Staff still see it on a draft.
- Staff cancelling a shipped order still gets 409 `wrong_status`. Customers and invoiced orders are unchanged.
- The README rules line and the cancel row in docs/api.md now say that staff cancel drafts only.
- Tests that cancelled a placed order with a staff session now use an admin session. New tests cover each acceptance criterion.

## How verified

- `bash scripts/test.sh` passed (type check and the full test suite), and `npm run build` passed.
- Manual checks: none in a browser. The browser check is left to the AI reviewer, which runs after verify.
- Not verified here: the sandbox deploy check, which runs at deploy.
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
- AC12: `bash scripts/test.sh` and `npm run build` - passed

## Risk and rollback

- Risk: a staff cancel could race with a place request. Mitigation: the status read and the cancel run in one transaction with a row lock on the order.
- Risk: staff who relied on cancelling placed orders must now ask an admin. This is the intended rule.
- No schema change and no data migration. Rollback: revert the commit.

## Out of scope

- Asking for a reason when an order is cancelled.
- Changing who may place, ship, invoice or return an order.
- Changing customer access, which stays 403 `not_allowed` on the cancel action.
- Changing what happens to an invoiced order, which still cannot be cancelled.
