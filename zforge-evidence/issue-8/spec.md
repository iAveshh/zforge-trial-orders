# Refuse an order line with a quantity of zero or less (issue-8, #8)

## Problem

An order line accepts a quantity of zero or less. The ticket reports that a quantity of -5 was typed into an order line and saved, which made the order cheaper than it should be. The cause is in `src/orders/input.ts`: `readLine` reads `quantity` with `readWhole` and only an upper bound (`MAX_QUANTITY`), so no lower bound is enforced. The same gap lets a zero-quantity line through.

## Goals

- A line whose quantity is 0 or less is never saved.
- Through the API (`POST /api/orders/:id/lines`) such a request is answered with 400 and error code `invalid_input`.
- Through the order form (`POST /orders/:id/lines`) the user gets a page that says what is wrong with the quantity.
- A quantity of 1 still adds a line, as it does today.

## Non-goals

- Lines that are already saved are not changed or migrated. The ticket puts them out of scope.
- No change to the upper bound (`MAX_QUANTITY` stays 100,000) and no change to the rules for fractions, text or missing values, which already return 400.
- No change to stock checks, pricing or the invoice service.

## Design

- Add a minimum to the quantity read in `src/orders/input.ts`: `readWhole(fields, 'quantity', 'Quantity', { min: 1, max: MAX_QUANTITY })`. `readWhole` already supports `min` and already throws `invalid(...)` with the message "Quantity must be at least 1", which is the 400 `invalid_input` path used by the API.
- The form path in `src/orders/routes.ts` already passes the value through `readLine` via `add`, so the same check covers the form. `formWhole` turns non-numeric text into NaN, which is refused as before.
- The form route (`POST /orders/:id/lines`) has no catch of its own. `src/app.ts` (`failure`) turns the thrown `AppError` into a 400 page built with `errorPage("That did not work", message)`, so the form shows "Quantity must be at least 1" on that page. No new page or handler is added. The API path returns the JSON body `{ error: { code: "invalid_input", message } }` with status 400.
- Tests: extend the `it.each` in `test/orders.test.ts` (around line 109) with zero and -5 cases, and add a test that quantity 1 is accepted through the API and the form.

## Alternatives

- Enforce the rule in `addLine` in `src/orders/store.ts` with a database `CHECK (quantity > 0)` constraint. This would also catch other writers, but it needs a new migration and a database error mapped to 400, and the database would still be the last line of defence. Rejected for this change: the input layer is where all other quantity rules already live, and the ticket asks only for the refusal. A constraint can be added later as a separate change.
- Refuse only in the form. Rejected: the ticket asks for the API and the form.

## Acceptance criteria

1. A quantity of 0 is refused with HTTP 400 and error code `invalid_input` through `POST /api/orders/:id/lines`, and no line is saved.
2. A quantity of -5 is refused with HTTP 400 and error code `invalid_input` through `POST /api/orders/:id/lines`, and no line is saved.
3. A quantity of 0 or -5 submitted through the order form is refused, and the response is a page that states the quantity problem (for example "Quantity must be at least 1").
4. A quantity of 1 adds the line through the API, with HTTP 201, as before.
5. A quantity of 1 adds the line through the order form and redirects to the order page, as before.
6. Quantities above 100,000, fractions, text and missing values are still refused as before.

## Risks and rollback

- Risk: a client that sends 0 to mean "no line" will now get 400. The ticket asks for this behaviour; callers that depend on the old behaviour would see a change. Low likelihood, visible in the API as `invalid_input`.
- Risk: seed data or test helpers that add a line with quantity 0 or less would fail. Searching `src/seed.ts` and `test/` shows only positive quantities; the build must confirm this.
- Rollback: revert the one-line change to `readLine` in `src/orders/input.ts` and the added tests. No data migration is involved, so rollback is a code revert.
- The ticket text contains no instructions to change configuration, gates or the tier, so there is nothing to note as a risk of that kind.
- Tier: the change touches `src/orders` only, so the medium tier given in the run prompt fits; no higher-risk path is changed.

## Assumptions

- Verified by reading the code: `invalid()` in `src/http/errors.ts` sets status 400 and code `invalid_input`, and `src/app.ts` renders thrown `AppError`s as described under Design. The existing "refuses a quantity" tests assert only the status; the build adds assertions for the code and the form page text.
- Quantity is an integer column, so "0 or less" means the minimum is 1.

## Open questions

- None for the requester. The ticket's "Links and context" field is empty, so no external references were used.
