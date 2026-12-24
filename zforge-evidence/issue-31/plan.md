# Plan: returns on the order page (issue-31)

Spec: `zforge-evidence/issue-31/spec.md` (as revised after the `/zforge revise`). Tier: medium.
Test command: `bash scripts/test.sh`. Build command: `npm run build`.

Conventions used in every task:
- Form fields: the return form names each quantity input `line_<lineId>` (the line id, as the spec asks), and the state select `state`.
- The route turns the form into the API body: `state`, and `lines` with one `{ lineId, quantity }` per line of the order. A line whose field is empty or holds a typed `0` is left out. Any other value goes through `formWhole`, so text such as `1.5` or `abc` gives `invalid_input`; a negative number is passed as typed, so the store answers `return_not_allowed`.
- Errors are not turned into notice codes: the store's error reaches the error page with its status and code (as the other order forms do). Success redirects to `/orders/<orderId>` with no query string.
- No client-side script. No warehouse name in tests (the stock rule stays as it is in `recordReturn`).

## Task 1: store helper `listReturnRows` with the shared amount rule

Files:
- `src/returns/store.ts`: move the per-return amount calculation of `listReturns` into a function that both `listReturns` and the new helper call. Add `listReturnRows(pool, orderId)`, returning each return with `id`, `state`, `refundedAt`, `createdAt` (from `returns.created_at`), `lines` (`{ lineId, quantity }`) and `refundCents`, oldest first by id. Extend `ReturnAnswer` only in the new helper's own type (`ReturnRow`-style type), not in the API answer.
- `src/returns/store.ts`: `listReturns` keeps the same answers.

Test first:
- `test/returns-rows.test.ts` (new): on a shipped order with two returns (the second priced after the first), `listReturnRows` gives the same `refundCents` and `refundedAt` as `listReturns`, and a `createdAt` that is a `Date`. Unknown order gives `not_found`, as `listReturns` does.
- Run: `bash scripts/test.sh` — expected: the new test fails (helper missing).

Implement, then run `bash scripts/test.sh` — expected: passes, including `test/returns-api.test.ts` and `test/returns-refund.test.ts` unchanged.

Commit: `Add listReturnRows with the shared return amount rule`

## Task 2: order page returns section

Files:
- `src/orders/pages.ts`: a `returnsSection(order, returns, lines)` function. Shown only when `order.status === 'shipped'`. Table columns: date (`day(createdAt)`, the existing UTC `YYYY-MM-DD` helper), state, each line's quantity returned (one cell per line, or a text "product: n" list), `formatCents(refundCents)`, and refund status: the time `refundedAt` as ISO text, or a `Pay back` form `method="post" action="/returns/<id>/refund"` with no fields when `refundedAt` is `null`. Empty list: a "No returns" line, and the form still shows.
- The return form: `method="post"`, `action="/orders/<id>/returns"`, a `select name="state"` with `unopened` and `damaged`, and for each order line a row showing product code and name, pieces shipped, and pieces already returned (sum over the rows of `listReturnRows`), plus `<input name="line_<lineId>" type="number" min="0">`. Empty inputs are allowed.
- `orderPage` gets the returns as an extra argument; the section goes before `actions(order)`.
- `src/orders/routes.ts` (the `GET /orders/:id` handler) calls `listReturnRows` and passes the result to `orderPage`.

Test first (`test/returns-web.test.ts`, new, using `startApp` and the order helpers in `test/helpers/orders.ts`):
- A shipped order shows the section, the state select, one quantity input per line named `line_<id>`, and the "No returns" text.
- A placed or draft order shows no "Returns" heading.
- Run: `bash scripts/test.sh` — expected: these fail.

Implement, then `bash scripts/test.sh` — expected: passes.

Commit: `Show returns and the return form on the order page`

## Task 3: web route to record a return from the form

Files:
- `src/returns/routes.ts` (or a web section of it, following `src/orders/routes.ts`): `POST /orders/:id/returns`. Reads `context.fields`: `state` (must be `unopened` or `damaged`, else `invalid_input` through `readReturn`), and for each line of the order read `line_<lineId>`. Empty or typed `0` drops the line. Other values go through `formWhole`. Calls `recordReturn(pool, id, state, lines)`, then `{ redirect: '/orders/<id>' }`.
- The Origin check is inherited: `src/app.ts` already refuses a foreign `Origin` on every POST before routing. Add no check; only test it.
- Field-to-body mapping, explicit: read the order's lines with `getOrder(pool, id)` (the same source the page uses). Build `body = { state: fields.state, lines: [...] }` where each order line `l` gives an entry only if `fields['line_' + l.id]` is neither empty nor the typed string `0`; its `quantity` is `formWhole(value)`, except that a value that starts with `-` is passed as `Number(value)` so the store refuses it. Then call `readReturn(body)` and `recordReturn(pool, id, state, lines)`. `readReturn` still checks the shape, so a bad `state` gives `invalid_input`.

Test first (in `test/returns-web.test.ts`):
- Sending `state=unopened` with `line_<id>=1` on a shipped order gives 303 to `/orders/<id>`, and the order page then lists the return with its date and the `refundCents` amount.
- A quantity of `1.5` or `abc` gives 400 `invalid_input`, and nothing is saved (`listReturns` is empty).
- A negative quantity gives 409 `return_not_allowed`, and nothing is saved.
- A typed `0` and an empty field give the same result as leaving the line out.
- A foreign `Origin` (`app.form` with `origin: 'https://evil.example'`) gives 403 `foreign_origin`, and nothing is saved.
- Run: `bash scripts/test.sh` — expected: these fail.

Implement, then `bash scripts/test.sh` — expected: passes.

Commit: `Record a return from the order page form`

## Task 4: web route to pay back a return

Files:
- `src/returns/routes.ts`: `POST /returns/:id/refund`, with no body. Calls `refundReturn(pool, id)` and redirects to `/orders/<orderId>` from the answer (as `/emails/:id/resend` does). `:id` is checked by `findRoute` and the existing `not_found` handling.

Test first (in `test/returns-web.test.ts`):
- A paid, shipped order with an unrefunded return: the pay-back form posts and gives 303 to the order; the order page then shows a refund time and no "Pay back" button for that return.
- A second press gives 409 `already_refunded` with the store's message in the error page, and changes nothing.
- An unpaid invoice gives 409 `not_paid`.
- A malformed `:id` (`abc`, `0`) gives 404 `not_found`.
- A foreign Origin gives 403 `foreign_origin`.
- `refund_declined` and `refund_failed`: the app has no seam to inject a declined provider (`AppOptions` has only `pool` and `invoiceServiceUrl`, and the `refund` stand-in always succeeds), and this change adds none. Cover the two codes at store level: `test/returns-refund.test.ts` already passes a `refundFn` to `refundReturn`; add there (or confirm present) a case per code that checks the error code, the message, and that `refunded_at` stays null. The route passes store errors through unchanged, and Task 4's web tests cover that error page path with `not_paid` and `already_refunded`. State this gap in the PR comment.
- Run: `bash scripts/test.sh` — expected: these fail.

Implement, then `bash scripts/test.sh` — expected: passes.

Commit: `Pay back a return from the order page`

## Task 5: stock and money parity with the API

Files: none in production code (the rules are already in `recordReturn` and `refundReturn`).

Test first (in `test/returns-web.test.ts`):
- A return of unopened pieces sent from the page changes the stock of the products by the same amounts as the same return sent through `POST /api/orders/:id/returns` on another order with the same lines. Compare the stock before and after for both; do not name a warehouse in the test.
- A damaged return sent from the page changes no stock.
- The `refundCents` of the page-recorded return equals the API-recorded one.
- Run: `bash scripts/test.sh` — expected: passes if Tasks 3 and 4 are right; if it fails, fix the route, not the store.

Commit: `Test that page returns match the API stock and amounts`

## Task 6: build and full check

- Run `bash scripts/test.sh` — expected: all tests pass, including the existing returns tests (AC 7).
- Run `npm run build` — expected: passes.
- No commit needed unless a fix was made in this task.

## Acceptance criteria map

- AC1 (form with state select and a pieces input per line): Task 2.
- AC2 (form records return through `recordReturn`; page lists date, pieces, state, `refundCents`): Tasks 2 and 3.
- AC3 (Pay back button when unrefunded; refund time after success): Tasks 2 and 4.
- AC4 (`return_not_allowed` and `invalid_input` show the reason, save nothing): Task 3.
- AC5 (`not_paid`, `already_refunded`, `refund_declined`, `refund_failed` show the reason, change nothing): Task 4.
- AC6 (no returns section for a non-shipped order): Task 2.
- AC7 (API answers unchanged; tests green): Tasks 1 and 6.
- AC8 (page return has the same stock change as the API; damaged changes no stock): Task 5.
- AC9 (empty or typed 0 left out; negative gives `return_not_allowed`; non-whole gives `invalid_input`; nothing saved when refused): Task 3.

## Order and green tree

Tasks run in order 1 to 6. Each task ends with `bash scripts/test.sh` passing and `npm run build` passing, so the tree is green after each commit.
