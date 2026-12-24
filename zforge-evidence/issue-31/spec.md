# Returns: web page (issue-31, #31)

## Problem

The office records returns too, and does not use the API. A return of a shipped order can only be recorded through `POST /api/orders/:id/returns`, and a refund only through `POST /api/returns/:id/refund` (issue-29). Nobody can do either from the order page, so the office has no way to record a return or pay it back there.

## Goals

- The order page of a shipped order has a form for a return: the state (`unopened` or `damaged`, applying to the whole return) and the number of pieces that came back for each line.
- After the form is sent, the order page lists every return of the order with its date, its pieces, whether they were unopened or damaged, and its refund amount.
- Each return that is not refunded yet has a button that pays its refund back, through the same refund rule as the API.
- A return that is not allowed, or a refund that is refused, shows the reason given by the store on the page.
- The web page uses the same store functions as the API (`recordReturn`, `refundReturn`, and the amount rule behind `listReturns`), so the page and the API apply the same rules and amounts.

## Non-goals

- Changing or deleting a return (ticket: out of scope).
- Partial refunds. The button pays the whole `refundCents` of the return, as the API does.
- Any change to the API answers or to the rules in `docs/api.md`: `POST /api/orders/:id/returns`, `GET /api/orders/:id/returns` and `POST /api/returns/:id/refund` keep their current bodies and answers.
- A real payment provider. The refund goes through the stand-in `refund` in `src/payments/provider.ts`, as before.
- Refund e-mails, and any change to the e-mail queue.
- Client-side script of any kind, including disabling the submit button.

## Design

Order page (`src/orders/pages.ts`, the order page that already shows the ship, cancel, invoice and e-mail forms):

- A new section "Returns" on the order page. It is shown for every shipped order, and for no other status.
- The section lists the returns of the order, oldest first, as a table: date (`YYYY-MM-DD` of the return's `created_at` in UTC, formatted like the `day` helper that the order list uses in `src/orders/pages.ts`), state, each line's quantity returned, `refundCents` (formatted like other amounts) and refund status (the time of the refund, or a "Pay back" button when `refundedAt` is `null`).
- The date comes from the `returns.created_at` column, which the table already has (`db/migrations/005_returns.sql`). The API answer does not carry it and does not change: the page reads it through a store helper that returns the same rows as `listReturns` plus `created_at`.
- Under the table, a form for a new return, `method="post"`, `action="/orders/:id/returns"`: a select for the state (`unopened`, `damaged`) and, for each line of the order, a number input for the pieces that came back. Each line row shows the product, the pieces shipped and the pieces already returned (the sum of that line's quantities over the returns of the order, read from the same rows as the list), so the office can see the limit. Inputs are named by the line id.

Web routes (`src/orders/routes.ts` or the returns routes module, following how the other order-page forms are routed):

- `POST /orders/:id/returns`: reads the form fields and builds the same body as the API: `state`, and `lines` with one entry per line of the order. The route drops a line whose quantity field is empty or holds a typed `0` before any number parsing, so it is left out (0). A quantity that is negative is sent as typed, so the store answers `return_not_allowed` (the rules, not the form check, refuse it, as they do for the API). Any other value (text such as `1.5` or `abc`) is parsed by `formWhole`, which refuses it with `invalid_input`, and nothing is saved. The route then calls `recordReturn`. On success it redirects to `/orders/:id` with no notice in the URL. On any error the route lets the store's error through: the response carries the store's status and code, and the error page shows the store's message, as the other order-page forms do; nothing is saved.
- `POST /returns/:id/refund`: takes no body, calls `refundReturn`, and redirects to `/orders/<orderId>` of the refunded return, as `/emails/:id/resend` does. On success the return shows its refund time. On `not_paid`, `already_refunded`, `refund_declined` or `refund_failed` the route lets the store's error through, and the error page shows the store's message. Nothing is saved for any error.
- The "Pay back" button is the form `method="post"`, `action="/returns/<returnId>/refund"` with no body fields.
- Both routes check the `:id` (the order id, or the return id on the refund route) the way the API does (`not_found` for a malformed or unknown id), and apply the same Origin check as the other POST forms of the order page. A POST with a foreign `Origin` header is refused with `foreign_origin` and nothing is saved; a POST without an `Origin` header is handled as the other order-page forms handle it.
- No notice code travels in the URL. Success needs no message beyond the new row or the refund time shown on the page. Error text comes from the store and is HTML-escaped by the error page; the page never shows a stack trace.

Store (`src/returns/store.ts`): one new read helper `listReturnRows(pool, orderId)`, returning each return with its lines (the quantities), `created_at` and the same `refundCents` that `listReturns` gives. The amount rule is shared, not copied: it may be moved into a function that both helpers call, and `listReturns` keeps the same answers. The page reads only `listReturnRows`; the API answers are not changed. A return made from the page stores its stock movement through `recordReturn`, exactly as the API does: unopened pieces go back into stock, damaged pieces do not. The page adds no stock rule of its own.

Tests:

- A new test file `test/returns-web.test.ts` covers the web routes with the same test database as the other page tests: the form lists a return after it is sent; a return the rules forbid shows its reason and saves nothing; the pay-back button refunds once and the second press shows the `already_refunded` message; an unpaid invoice shows `not_paid`; a shipped order without returns shows the empty table and the form.
- Also covered: a foreign `Origin` on both routes is refused with `foreign_origin`; a malformed `:returnId` gives `not_found`; a refund refused with `refund_declined` or `refund_failed` shows its message and leaves the return unrefunded; a return of unopened pieces sent from the page makes the same stock change as the same return sent through `POST /api/orders/:id/returns`, and damaged pieces change no stock; a non-whole quantity gives `invalid_input` and saves nothing; a negative quantity gives `return_not_allowed` and saves nothing; a typed 0 is left out like an empty field.
- Existing returns tests stay green. `bash scripts/test.sh` is the test command.

## Alternatives

- Call the API over HTTP from the order page with client-side script. Rejected: the page is server-rendered with plain forms, and the office's browser would need the Origin and JSON handling for each call. A store call from the route keeps one code path and needs no script.
- Disable the submit button after the first press with a script. Rejected: the pages have no script, and this change adds none.
- Carry the error or success text in the URL as a notice code. Rejected: the other order-page forms let the store's error through, and the page then shows the store's own message, which names the exact reason.
- Add `createdAt` to the API return answer so the page reads it from the API. Rejected: the ticket asks for a page, and the API contract in `docs/api.md` does not need a new field for it.
- A separate returns page. Rejected: the ticket asks for the order page.

## Acceptance criteria

1. The order page of a shipped order shows a return form with a state select (`unopened` or `damaged`) and a pieces input for each line of the order.
2. Sending the return form with valid pieces records the return through `recordReturn`, and the order page then lists the return with its date, its pieces per line, unopened or damaged, and its refund amount (`refundCents`).
3. Each listed return whose `refundedAt` is `null` shows a "Pay back" button; pressing it calls `refundReturn` and, on success, the return shows its refund time and no button.
4. A return that the rules forbid (`return_not_allowed`) shows the store's reason and saves nothing; the same holds for `invalid_input`.
5. A refund that is refused (`not_paid`, `already_refunded`, `refund_declined` or `refund_failed`) shows the store's reason and changes nothing.
6. The order page of an order that is not shipped shows no returns section.
7. The API answers of `POST /api/orders/:id/returns`, `GET /api/orders/:id/returns` and `POST /api/returns/:id/refund` are unchanged, and their tests stay green.
8. A return sent from the order page makes the same stock change as the same return sent through `POST /api/orders/:id/returns`: unopened pieces change the stock as the API does, and damaged pieces change no stock.
9. A quantity that is empty or a typed 0 is left out (0); a negative quantity answers `return_not_allowed`; a quantity that is not a whole number answers `invalid_input`; in each refused case nothing is saved.

## Risks and rollback

- A double press of the pay-back button: the store's row locks and the `refunded_at` check make a second refund answer `already_refunded` (AC3, AC5).
- A repeated submit of the return form records a second return while pieces are still left to return, as the other forms of the order page do. The requester accepted this (feedback on this spec), so no idempotency token is added in this change.
- A form that sends a quantity above what is left to return: the store rules refuse it (`return_not_allowed`), and the page shows the reason (AC4).
- A web route that skips the Origin check would allow a cross-site form post to record a return or a refund. The routes apply the same Origin check as the other POST forms of the order page.
- Money: the page calls the same `refundReturn` as the API, so the amount paid is the stored `refund_cents` and cannot differ between the page and the API.
- Stock: issue #69 will send unopened pieces to the order's warehouse instead of always `Main`. This change does not name a warehouse; it calls the same `recordReturn` as the API, so it follows whatever stock change that rule makes.
- No migration in this change. Rollback is a code revert: the order page loses the section, and the API and data are unchanged.
- The ticket text and its links contain no instructions beyond the requirements; nothing asks to change gates, config or secrets.
- Tier: the run's tier is medium. The change touches money on a page, but no migration and no new external call; a reviewer may consider it riskier, and this spec does not change the tier.
- Dependency: issue-29 (refund API, commit ffa1031) is merged; this change builds on `refundReturn` and must not change its rules.

## Assumptions

- The order page's existing forms are plain HTML forms that post `application/x-www-form-urlencoded` bodies; the new forms follow that pattern.
- The return form is shown on every shipped order, even when every piece was already returned; the rules then refuse a return and the page shows the reason.
- An empty pieces input, or a typed 0, means 0 for that line; a return with no line above 0 is refused by the rules with `return_not_allowed`, and the page shows the reason.
- The date shown is the UTC day of the return's `created_at`, formatted `YYYY-MM-DD` like the `day` helper in `src/orders/pages.ts`, which the order list uses.
- The pay-back button and the return form need no extra confirmation step; the office sees the amount before pressing the button.

## Open questions

None. The repeated-submit question was answered by the requester (no token in this change).
