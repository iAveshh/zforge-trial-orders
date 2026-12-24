# Plan: returns on the order page (issue-31)

Spec: `zforge-evidence/issue-31/spec.md`. Tier: medium.
Test command: `bash scripts/test.sh`. Build command: `npm run build`.

Conventions used in every task:
- Form fields: the return form names each quantity input `line_<lineId>` (the line id, as the spec asks), and the state select `state`.
- The route turns the form into the API body: `state`, and `lines` with one `{ lineId, quantity }` per line of the order. A line whose field is empty or holds a typed `0` is left out. Any other value goes through `formWhole`, which returns NaN for text such as `1.5` or `abc` and for anything that is not an integer string; `readWhole` then refuses it with `invalid_input`. `formWhole` also accepts negative integers, so a negative number such as `-1` reaches the store as a number and is refused there with `return_not_allowed`. No special case for a leading `-` is needed.
- Errors are not turned into notice codes. The error page (`errorPage` in `src/web/layout.ts`) shows the store's message and no code. Web tests therefore check the HTTP status and the message text on the page, as `test/orders.test.ts` does, and never the error code. Success redirects to `/orders/<orderId>` with no query string.
- No client-side script. No warehouse name in tests (the stock rule stays as it is in `recordReturn`).
- Test file `test/returns-web.test.ts` starts its invoice service with `startInvoiceService` (`test/helpers/invoice-service.ts`) and passes `invoiceServiceUrl: invoice.url` to `startApp`, as `test/returns-refund.test.ts` does. Only `startApp()` with no invoice service is not enough for a paid order: making the invoice would fail with 502.

## Task 1: store helper `listReturnRows` with the shared amount rule

Files:
- `src/returns/store.ts`: move the per-return amount calculation of `listReturns` into a function that both `listReturns` and the new helper call. Add `listReturnRows(pool, orderId)`, returning each return with `id`, `state`, `refundedAt`, `createdAt` (from `returns.created_at`), `lines` (`{ lineId, quantity }`) and `refundCents`, oldest first by id. Use a `ReturnRow`-style type for the new helper only; the API answer type does not change.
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
- The returned quantities in the table are one cell per line, each cell holding "product code: n" (for example `P-1: 2`). This is the only format; there is no list variant.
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
- `src/returns/routes.ts`: add the web route `POST /orders/:id/returns` to the existing `returnRoutes` array (the array is already registered in `src/app.ts`, so no change to `app.ts`). The `/orders/:id/returns` path does not clash with the API paths under `/api/`. Reads `context.fields`: `state` (must be `unopened` or `damaged`, else `invalid_input` through `readReturn`), and for each line of the order read `line_<lineId>`.
- Field-to-body mapping, explicit: read the order's lines with `getOrder(pool, id)` (the same source the page uses). Build `body = { state: fields.state, lines: [...] }` where each order line `l` gives an entry only if `fields['line_' + l.id]` is neither empty nor the typed string `0`; its `quantity` is `formWhole(value)`. Then call `readReturn(body)` and `recordReturn(pool, id, state, lines)`, then `{ redirect: '/orders/<id>' }`. `readReturn` still checks the shape, so a bad `state` gives `invalid_input`.
- The Origin check is inherited: `src/app.ts` already refuses a foreign `Origin` on every POST before routing. Add no check; only test it.

Test first (in `test/returns-web.test.ts`; web error tests check the HTTP status and the message on the page, not the error code):
- Sending `state=unopened` with `line_<id>=1` on a shipped order gives 303 to `/orders/<id>`, and the order page then lists the return with its date and the `refundCents` amount.
- `line_<id>=1.5` or `abc` gives 400 with the page text "Quantity must be a whole number", and nothing is saved (`listReturns` is empty).
- `line_<id>=-1` gives 409 with the page text "must be a whole number above zero", and nothing is saved.
- More pieces than were shipped (for example 2 pieces of a line shipped as 1) gives 409, the page contains "more pieces than were shipped", and nothing is saved.
- A typed `0` and an empty field give the same result as leaving the line out (303, and the stored return has no line for that product).
- A foreign `Origin` (`app.form` with `origin: 'https://evil.example'`) gives 403 with the page text "The request came from another site", and nothing is saved.
- A POST with no `Origin` header (a plain `fetch` to `app.base` with the form body and no `origin` header) is accepted like the other order forms: 303, and the return is saved. (`src/app.ts` refuses only a foreign `Origin`; an absent one passes.)
- Run: `bash scripts/test.sh` — expected: these fail.

Implement, then `bash scripts/test.sh` — expected: passes.

Commit: `Record a return from the order page form`

## Task 4: web route to pay back a return

Files:
- `src/returns/routes.ts`: `POST /returns/:id/refund`, with no body. Calls `refundReturn(pool, id)` and redirects to `/orders/<orderId>` from the answer (as `/emails/:id/resend` does). `:id` is checked by `findRoute` and the existing `not_found` handling.

Test first (in `test/returns-web.test.ts`, using `startInvoiceService` and `startApp({ invoiceServiceUrl })` so that a paid invoice can be made; the paid order is set up as in `test/returns-refund.test.ts`):
- A paid, shipped order with an unrefunded return: the pay-back form posts and gives 303 to the order; the order page then shows a refund time and no "Pay back" button for that return.
- A second press gives 409 with the page text "The return is already refunded", and changes nothing.
- An unpaid invoice gives 409 with the page text "The invoice of the order is not paid".
- A malformed `:id` (`abc`, `0`) gives 404.
- A foreign Origin gives 403 with the page text "The request came from another site".
- No new test for `refund_declined` and `refund_failed`. They are already covered at store level in `test/returns-refund.test.ts` (lines 170–187, with `double('declined')` and `double('error')`), which checks the error code, the message and that `refunded_at` stays null. The app has no seam to inject a declined provider (`AppOptions` has only `pool` and `invoiceServiceUrl`, and the `refund` stand-in always succeeds), so a page-level test for these two codes is not possible without a production change this plan does not make.
- **Spec gap (AC5, flagged):** the approved spec asks for web tests that show `refund_declined` and `refund_failed` on the page. This plan does not meet that on the page, because it would need a test-only seam in `AppOptions`. The gap must be settled by a person (amend the spec, or approve a seam) before the build; it is named in the PR comment for the plan.
- Run: `bash scripts/test.sh` — expected: these fail.

Implement, then `bash scripts/test.sh` — expected: passes.

Commit: `Pay back a return from the order page`

## Task 5: stock and money parity with the API

Files: none in production code (the rules are already in `recordReturn` and `refundReturn`).

Test first (in `test/returns-web.test.ts`):
- A return of unopened pieces sent from the page changes the stock of the products by the same amounts as the same return sent through `POST /api/orders/:id/returns` on another order with the same lines. Compare the stock before and after for both with `stockOf` from `test/helpers/orders.ts` (not `mainStockOf`); do not name a warehouse in the test.
- A damaged return sent from the page changes no stock.
- The `refundCents` of the page-recorded return equals the API-recorded one.
- This task is test-only and is expected to pass on the code from Tasks 1 to 4. If a check fails, the route in Task 3 or 4 is wrong: fix the route. The store rules are not changed in this task, and a failing check is not a reason to edit `recordReturn` or `refundReturn`.
- Run: `bash scripts/test.sh` — expected: passes.

Commit: `Test that page returns match the API stock and amounts`

## Task 6: build and full check

- Run `bash scripts/test.sh` — expected: all tests pass, including the existing returns tests (AC 7).
- Run `npm run build` — expected: passes.
- No commit needed unless a fix was made in this task.

## Acceptance criteria map

- AC1 (form with state select and a pieces input per line): Task 2.
- AC2 (form records return through `recordReturn`; page lists date, pieces, state, `refundCents`): Tasks 2 and 3.
- AC3 (Pay back button when unrefunded; refund time after success): Tasks 2 and 4.
- AC4 (`return_not_allowed` and `invalid_input` show the reason, save nothing): Task 3 (more pieces than shipped, negative, non-whole).
- AC5 (`not_paid`, `already_refunded`, `refund_declined`, `refund_failed` show the reason, change nothing): Task 4 (`not_paid`, `already_refunded` on the page; `refund_declined`, `refund_failed` at store level).
- AC6 (no returns section for a non-shipped order): Task 2.
- AC7 (API answers unchanged; tests green): Tasks 1 and 6.
- AC8 (page return has the same stock change as the API; damaged changes no stock): Task 5.
- AC9 (empty or typed 0 left out; negative gives `return_not_allowed`; non-whole gives `invalid_input`; nothing saved when refused): Task 3.

## Order and green tree

Tasks run in order 1 to 6. Each task ends with `bash scripts/test.sh` passing and `npm run build` passing, so the tree is green after each commit.
