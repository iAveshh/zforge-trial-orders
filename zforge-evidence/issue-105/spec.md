# Only admins cancel a placed order (issue-105, #105)

## Problem

A placed order was cancelled by mistake, and the customer then waited for it. Today staff and admins can both cancel a draft or a placed order through the cancel action (`POST /api/orders/:id/cancel`, or the "Cancel order" button on the order page). The ticket asks that cancelling a placed order be limited to admins. It builds on issue 49 (sign-in rights on orders).

## Goals

- Staff can cancel a draft order, as today.
- Staff cannot cancel a placed order. The API answers 403 with error code `not_allowed`, and the order page does not show them the "Cancel order" button for a placed order.
- Admins can cancel a draft and a placed order, as today.

## Non-goals

- Asking for a reason when an order is cancelled (the ticket puts this out of scope).
- Changing who may place, ship, invoice or return an order.
- Changing customer access: customers already get 403 `not_allowed` on the cancel action and keep that.
- Changing what happens to an invoiced order: it still cannot be cancelled (409 `invoiced`).
- Changing the rights rules of issue 49 beyond the cancel action.

## Design

- Role names used by the code: `admin`, `staff` and `customer` (the `Role` type in `src/accounts/store.ts`).
- Enforcement: `cancelOrder` in `src/orders/store.ts` takes the viewer's role (or a flag "may cancel placed orders") as a new argument. Inside its own transaction, after `lockOrder` has locked the order row, it reads the status; when the caller is `staff` and the status is `placed`, it throws `AppError(403, 'not_allowed', ...)`. Doing the check after the lock means a concurrent place or ship cannot slip past it. This check runs before the invoice check, so a staff cancel of an invoiced placed order gets 403, not 409 `invoiced`.
- The cancel route in `src/orders/routes.ts` (the `action('cancel', ...)` entry) passes the viewer's role from the request context into `cancelOrder`. The form route `POST /orders/:id/cancel` shares the same `action` helper, so it gets the same check.
- Order page: the `/orders/:id` handler in `src/orders/routes.ts` passes the viewer's role to `orderPage`; `orderPage` in `src/orders/pages.ts` gets one new parameter (whether the viewer may cancel placed orders) and passes it to `actions(order)`, which shows the "Cancel order" button for a placed order only when that flag is set. Staff still see the button on a draft. Customers keep the existing customer view.
- Staff cancelling a shipped order keeps today's answer (409 `wrong_status`); the new rule only covers placed orders.
- Documentation: update the cancel rows in `docs/api.md` and the rules line in `README.md` to say that staff cancel drafts only.

## Alternatives

- Hide the button only in the page: rejected, because the API would still let staff cancel a placed order.
- A new permission table: rejected as more than this change needs; the role check already exists in other routes (for example the admin-only account routes).

## Acceptance criteria

1. Staff cancelling a placed order through `POST /api/orders/:id/cancel` gets 403 with error code `not_allowed`, and the order stays `placed`.
2. Staff cancelling a placed order through the form `POST /orders/:id/cancel` is refused with the same error, and the order stays `placed`.
3. On the order page of a placed order, a staff viewer does not see the "Cancel order" button.
4. On the order page of a draft order, a staff viewer still sees the "Cancel order" button, and cancelling through it works.
5. Staff cancelling a draft order through `POST /api/orders/:id/cancel` gets 200 and the order status becomes `cancelled`.
6. An admin cancelling a draft order and an admin cancelling a placed order both succeed (200, status `cancelled`), as today.
7. On the order page of a placed order, an admin viewer sees the "Cancel order" button.
8. A customer's cancel request is still refused with 403 `not_allowed`, as today.
9. An admin cancelling an invoiced order still gets 409 `invoiced`, as today.
10. A staff cancel of a shipped order still gets 409 `wrong_status`, as today.
11. A staff cancel of an invoiced placed order gets 403 `not_allowed`, and the order stays `placed`.
12. The automated tests cover criteria 1 to 11, and `npm run build`, `bash scripts/test.sh` pass.

## Risks and rollback

- Risk: a staff cancel that passes the check and then races with a place request could cancel a placed order. Mitigation: the status read and the cancel run in one transaction with a row lock on the order.
- Risk: existing tests that cancel placed orders with a staff session would fail. The change updates those tests to use an admin session where the test is about cancelling a placed order.
- Risk: the change touches the order page template; the staff and admin views must be tested separately.
- Rollback: revert the commit. No schema change, so no data migration is needed.
- Ticket text does not ask for anything outside the cancel rule; no instructions aimed at the workflow were found in the ticket.
- Tier: the ticket carries `risk:high`; the change touches the order rights of staff and the cancel path, so high is right.

## Assumptions

- The staff role is named `staff` in the database and the `Role` type (the code comment in `src/orders/routes.ts` says "admin and staff").
- "Admins" means accounts with role `admin`; "staff" means accounts with role `staff`.
- The 403 body follows the existing `AppError` shape used by the account routes.
- No Jira project is configured (`jira` is not set in `zforge.yaml`), so the title has no Jira id.

## Open questions

- None for this draft. If the requester wants staff to cancel a placed order with an admin's approval instead, that would be a new feature and is out of this change.
