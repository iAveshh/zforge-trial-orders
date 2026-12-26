# Refuse a quantity below one (issue-138, #138)

## Problem
The requester reports that yesterday they could enter -3 pieces when adding a product to an order, and the sum went down.

The code on this branch does not allow that through the order form or the API. Both go through `readLine` (`src/orders/input.ts`), which requires a whole number of at least 1. This rule came with an earlier change (issue-8, commit dated 24 December 2026). Existing tests cover 0 and -5 through the API and the form, and the full test run on this branch passes. The report was therefore not reproduced from the code.

One gap remains in the browser: the Quantity field of the "Add a line" form (`src/orders/pages.ts`) has no lower limit. The browser lets a person type and submit -3, and only the server's error page refuses it. The review of the earlier change noted this and left it for a follow-up, because the page was outside that change's files.

## Goals
- A quantity below 1 is refused with an error, in the browser and in the API.
- The browser refuses it at the field, before the form is sent.
- Tests hold the reported value, -3, so the rule cannot be lost unnoticed.

## Non-goals
- Changing old orders, including any stored line with a quantity below 1.
- Changing the upper limit of 100,000 or the rules for returns, stock counts and transfers.
- A database constraint on stored order lines.

## Design
- Add `min="1"` to the Quantity input of the "Add a line" form. The browser then blocks the submission and shows its own message.
- Keep the server rule in `readLine` unchanged. It stays the authority: it answers 400 `invalid_input` with "Quantity must be at least 1" in the API and on the error page of the form route.
- Tests: add -3 to the refused quantities of the API test and of the form test, and assert that the order page's Quantity input carries `min="1"`. No line is stored in the refused cases.
- Verification of criterion 3: the automated test proves only that the input carries the minimum. That the browser blocks the submission is checked in the running application during review.
- No migration, no change to the API contract, no new dependency.

## Alternatives
- Change nothing, because the server already refuses. Rejected: the ticket asks for an error in the browser too, and the field itself accepts -3 today.
- Add a database check `quantity > 0` on order lines. Rejected for this ticket: one function, `addLine`, inserts order lines; the web and API routes reach it only through `readLine`, and the seed script calls it with its own fixed values, and a constraint raises the question of old rows, which is out of scope.
- Check in page script. Rejected: the input attribute does the same without script.

## Acceptance criteria
1. `POST /api/orders/:id/lines` with a quantity of -3 or 0 answers 400 with code `invalid_input`, and the order gets no line.
2. Posting the form route `/orders/:id/lines` with a quantity of -3 or 0 shows an error page saying "Quantity must be at least 1", and the order gets no line.
3. On the page of a draft order, the Quantity field has a minimum of 1, so the browser does not send the form with -3 or 0 and shows an error at the field.
4. A quantity of 1 is still accepted through the API and the form.

## Risks and rollback
- The risk is very low: one attribute on one form field, plus tests.
- The change may not remove what the requester saw, if it came from somewhere other than this code, for example an older running version. See Open questions.
- Lines stored with a negative quantity before the earlier rule, if any exist, stay as they are and still lower the sum.
- Rollback: revert the commit. No data changes.

## Assumptions
- "Adding a product to an order" means the "Add a line" form and `POST /api/orders/:id/lines`.
- The current server rule and its message are the wanted error.
- The browser's own field message counts as the error in the browser.

## Open questions
- Where did you enter -3 (which installation, which order, form or API, and was the line saved)? The current code refuses it, so if it was saved on an up-to-date installation, there is a path this spec does not cover.
