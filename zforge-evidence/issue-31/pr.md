# Returns: web page

## Why

The office records returns and pays them back only through the API. Nobody can do either from the order page, so this change adds a returns section to the order page of a shipped order. The office can now record a return, see the returns of the order, and pay a return back, all from that page.

## What changed

- A "Returns" section on the order page of a shipped order (no section on other statuses). It lists the order's returns, oldest first, with the date, the condition (unopened or damaged), the pieces per order line, the refund amount, and either the refund time or a "Pay back" button.
- A form under the list to record a return: a select for the condition, and a pieces input for each line showing the product, the pieces shipped and the pieces already returned.
- Two web routes, `POST /orders/:id/returns` and `POST /returns/:id/refund`. They call the same store functions as the API (`recordReturn`, `refundReturn`), so the page and the API apply the same stock and refund rules. Refusals show the store's own message on the error page.
- A store helper, `listReturnRows`, that returns the same rows and refund amounts as `listReturns` plus the time each return was recorded. The refund rule is now in one function that both helpers call.
- The API answers and `docs/api.md` are unchanged.

## How verified

- `bash scripts/test.sh` (type check and the full test suite, including the API, page and invoice service tests) passed, and `npm run build` passed.
- Manual checks: none on a running app.
- Per acceptance criterion, in order:
- AC1: test/returns-web.test.ts "shows the return form and the empty list on a shipped order (AC1, AC2)" - passed
- AC2: test/returns-web.test.ts "records the return, redirects to the order, and the page lists it (AC2)" - passed
- AC3: test/returns-web.test.ts "pays back a paid return, redirects to the order, and the page shows the refund time with no button" - passed
- AC4: test/returns-web.test.ts "refuses more pieces than were shipped with 409 and saves nothing (AC4)" and "refuses text and fractions with 400 and saves nothing (AC4, AC9)" - passed
- AC5: test/returns-web.test.ts "refuses a second payment with 409 and changes nothing" (already_refunded) and "refuses a return whose invoice is not paid with 409 and changes nothing" (not_paid); test/returns-web-refund-refusals.test.ts "shows refund_declined, saves nothing, and keeps the Pay back button (AC5)" and "shows refund_failed, saves nothing, and keeps the Pay back button (AC5)" - passed
- AC6: test/returns-web.test.ts "shows no returns section on a placed or draft order (AC6)" - passed
- AC7: test/returns-api.test.ts and test/returns-refund.test.ts, unchanged by this change and passing - passed
- AC8: test/returns-web.test.ts "changes stock by the same amounts and refunds the same as the same return through the API" and "changes no stock for a damaged return from the page" - passed
- AC9: test/returns-web.test.ts "leaves out a line with a typed 0 or an empty field (AC9)", "leaves out a line typed as any spelling of zero, such as 00 or -0 (AC9)", "refuses a negative quantity with 409 and saves nothing (AC9)", and "refuses text and fractions with 400 and saves nothing (AC4, AC9)" - passed

Not verified: a live browser session against a running server. The refusal tests for the page replace the stand-in payment provider's answer in the test process only.

## Risk and rollback

Medium tier. The change touches money on a page, but it adds no migration, no new external call and no dependency. The page refunds through the same `refundReturn` as the API, so the amount paid is the stored refund amount and cannot differ between the page and the API. A repeated press of "Pay back" is refused with `already_refunded`. A repeated submit of the return form records a second return while pieces are left to return, as the other order-page forms do; this was accepted on the spec. Rollback is a code revert: the order page loses the section, and the API and the data are unchanged.

## Out of scope

- Changing or deleting a return.
- Partial refunds: the button pays the whole refund amount of the return.
- Any change to the API answers or to `docs/api.md`.
- A real payment provider: the refund still goes through the stand-in refund.
- Refund e-mails and any change to the e-mail queue.
- Naming a warehouse for unopened pieces: the page follows whatever stock rule `recordReturn` applies.
