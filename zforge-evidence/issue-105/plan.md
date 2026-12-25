# Plan: only admins cancel a placed order (issue-105)

Tier: high. Spec: `zforge-evidence/issue-105/spec.md`. Test command: `bash scripts/test.sh` (type check, then the vitest suite). Build command: `npm run build`. Task 1 is the one red step (its new tests fail before the rule exists); every other task ends with `bash scripts/test.sh` green. The last task also runs `npm run build` and expects "passes".

Facts from the code that the tasks rely on:
- `src/accounts/access.ts` exports `ViewerAccount` (has `role: Role`); `Role` is in `src/accounts/store.ts` (`admin | staff | customer`).
- `src/http/errors.ts` exports `AppError(status, code, message)`, `conflict`, `notFound`, `invalid`.
- `src/orders/store.ts`: `lockOrder(client, id)` returns the locked status; `checkMove` locks, then throws `wrong_status` (409) when the move is not allowed. `cancelOrder` then checks the invoice (409 `invoiced`) and updates the row.
- `src/orders/routes.ts`: `action('cancel', ...)` builds both the API route and the form route; `/orders/:id` builds `orderPage(order, totals, returns, staff)`; `staff` is undefined for a customer.
- `src/orders/pages.ts`: `actions(order)` shows "Cancel order" when `invoiceId === null` and status is `draft` or `placed`. `orderPage` is called only from `src/orders/routes.ts`.
- Tests: `test/helpers/app.ts` signs in one role per run (`ZFORGE_TEST_ROLE`, admin by default). Other sessions come from `createAccount` and `createSession` in `src/accounts/store.ts`, and a request with a chosen token is `send(app, method, path, token, body)` in `test/helpers/access.ts`.

## Task 1: failing tests for the cancel rule

Files: create `test/cancel-rights.test.ts`.

Write the tests first (they must fail before Task 2). Create one staff account and one session (`createAccount(pool, email, hash, 'staff', null)` and `createSession`), and use the admin session of `startApp()` for the admin cases. Each case uses its own orders, built with `newOrder`, `placedOrder` and the invoice route. Cover acceptance criteria 1 to 11:
1. Staff `POST /api/orders/:id/cancel` on a placed order: 403, `error.code` `not_allowed`, order status still `placed`.
2. Staff `POST /orders/:id/cancel` (form) on a placed order: refused with 403 `not_allowed`, status still `placed`.
3. Staff GET `/orders/:id` on a placed order: no form whose action is `/orders/:id/cancel`.
4. Staff GET `/orders/:id` on a draft: the "Cancel order" button is present; staff cancel of the draft through that form (`POST /orders/:id/cancel`): 302 redirect, status `cancelled`.
5. Staff cancel of a draft via API `POST /api/orders/:id/cancel`: 200, status `cancelled`.
6. Admin cancel of a draft and of a placed order via API: 200, status `cancelled`.
7. Admin GET of a placed order: "Cancel order" button present.
8. Customer cancel (existing customer world in `test/access-customer.test.ts` already covers it): add one case here that the customer token gets 403 `not_allowed`, unchanged.
9. Admin cancel of an invoiced order: 409, `invoiced`.
10. Staff cancel of a shipped order: 409, `wrong_status`.
11. Staff cancel of an invoiced placed order: 403 `not_allowed` (not 409), status still `placed`.

Verification: `bash scripts/test.sh`. Expected result: the new cases fail for criteria 1, 2, 3, 11 and pass for the rest, so the file runs and the failure is the missing rule, not a setup error. Commit message: `Add tests for admin-only cancel of placed orders`.

## Task 2: enforce the rule in the store and pass the role from the routes

Files: `src/orders/store.ts`, `src/orders/routes.ts`.

Change `cancelOrder` to `cancelOrder(pool: pg.Pool, id: number, viewer: Role | undefined)`. The route change below is in the same commit, so the type check passes at every commit after this task. Inside its transaction, replace the `checkMove(client, id, 'cancelled')` call with:
- `const from = await lockOrder(client, id)`;
- if `viewer === 'staff' && from === 'placed'`, throw `new AppError(403, 'not_allowed', 'Only an admin can cancel a placed order')`; this runs before the invoice check, so an invoiced placed order gets 403;
- else `if (!canMove(from, 'cancelled')) throw conflict('wrong_status', ...)` with the same message `checkMove` uses, so a staff cancel of a shipped order keeps 409 `wrong_status`.
Keep the invoice check and the update as they are. Import `AppError` from `../http/errors.js` and the `Role` type from `../accounts/store.js` (`type` import). Check no import cycle is created by the `Role` import; `src/orders/store.ts` does not import accounts today, so use `import type`.

In `src/orders/routes.ts`, change the cancel entry to `...action('cancel', ({ pool, id, account }) => cancelOrder(pool, id, account?.role))`. The form route shares this helper, so no other change is needed there. Leave the other `action` entries as they are.

Verification: `bash scripts/test.sh`. Expected: all Task 1 API and form cases (criteria 1, 2, 4, 5, 6, 8 to 11) pass. Commit message: `Refuse staff cancels of placed orders`.

## Task 3: (merged into Task 2)

No separate task; the route change is part of Task 2.

## Task 4: hide the button on the order page for staff

Files: `src/orders/pages.ts`, `src/orders/routes.ts`.

- In `src/orders/pages.ts`, add a parameter to `actions`: `mayCancelPlaced: boolean`. Change the cancel condition to `order.invoiceId === null && (order.status === 'draft' || (order.status === 'placed' && mayCancelPlaced))`.
- Add a parameter `mayCancelPlaced: boolean` at the end of `orderPage` and pass it to `actions(order, mayCancelPlaced)`. No other call site changes apart from the one below.
- In `src/orders/routes.ts`, in the `/orders/:id` handler, pass `account?.role === 'admin'` as the new last argument: `orderPage(order, orderTotals(order.lines), returns, staff, account?.role === 'admin')`. A customer's view has no actions, so the flag does not change it.

Verification: `bash scripts/test.sh`. Expected: Task 1 page cases (criteria 3, 4, 7) pass. Commit message: `Show the cancel button on a placed order to admins only`.

## Task 5: documentation

Files: `docs/api.md` line 175 (the cancel row, currently "cancels a draft or placed order"), `README.md` line 51 (the rules line).

Change the `docs/api.md` row to say it cancels a draft order, or a placed order for an admin; staff cancel drafts only; the staff refusal is `not_allowed` (403). Change the README sentence to say that a draft can be cancelled by staff or an admin, a placed order by an admin only, and that an invoiced order cannot be cancelled. Keep the rest of both files unchanged.

Verification: `bash scripts/test.sh`. Expected: all tests pass; no test reads these doc lines. Commit message: `Document that only admins cancel placed orders`.

## Task 6: full check

Read `scripts/test.sh` first and record whether it sets `ZFORGE_TEST_ROLE`. Existing tests that cancel placed orders (`test/emails.test.ts`, `test/invoices.test.ts`, `test/orders.test.ts`, `test/order-page-warehouse.test.ts`) use the admin session from `startApp()` by default, so they keep passing. If `scripts/test.sh` does not set `ZFORGE_TEST_ROLE`, no staff run exists and no test changes. If it does, switch only the placed-order cancel cases in those files to an admin session, as the spec's risk section says. Then run `npm run build` (expected: passes) and `bash scripts/test.sh` (expected: all tests pass). Commit message: none needed unless this task changed a file.

## Acceptance criteria coverage

- 1, 2, 11: Task 1 cases; enforced by Tasks 2 and 3.
- 3, 4, 7: Task 1 page cases; Task 4.
- 5, 6, 8, 9, 10: Task 1 cases; unchanged behaviour, checked by Task 2 (the rule only adds the staff/placed case) and Task 3.
- 12: Task 6 (build and test) plus Tasks 1 to 5.

## Rollback

Revert the commits of Tasks 1 to 5. There is no schema change.
