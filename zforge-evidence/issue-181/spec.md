# Change the note of a draft order (issue-181, #181)

## Problem
The note of an order can only be set when the order is made (`POST /api/orders` and the New order form). A typing error in it stays for ever.

## Goals
- The note can be changed while the order is a draft, from the order page and through the API.

## Non-goals
- A history of changes (out of scope in the ticket).
- Changing the delivery note, discount code, source or any other field.
- Changing the note of a placed, shipped or cancelled order.
- A database migration: `orders.note` already exists (`text NOT NULL`, `db/migrations/002_orders.sql`), and an empty text is valid.

## Design
- **Input** (`src/orders/input.ts`): a reader for the new note. `note` must be present and be text. Line breaks `\r\n` are turned into `\n` first, then the value is trimmed and held to the same limit as on a new order (at most 500 characters, no NUL). An empty text is allowed and removes the note. A browser sends a textarea's line breaks as `\r\n` but counts each as one character for `maxlength`, so without this a note that fits in the field could be refused.
- **Store** (`src/orders/store.ts`): in one transaction, lock the order row with the existing `lockOrder` (unknown order: 404 `not_found`), refuse any status but `draft` with 409 `not_draft`, update `orders.note`, and return the order as `getOrder` gives it. The lock makes a change and a concurrent placing or cancelling take turns.
- **Routes** (`src/orders/routes.ts`): `POST /api/orders/:id/note` with `{ "note": "..." }` answers 200 with the order. `POST /orders/:id/note` (the form) does the same and redirects to `/orders/:id`. Neither is `customerAllowed`, so a customer gets 403 `not_allowed`, as for every other change to an order. Sign-in and foreign-origin checks apply as for all POSTs.
- **Page** (`src/orders/pages.ts`): the page of a draft, for admin and staff, has a form posting to `/orders/:id/note` with a textarea labelled Note (`maxlength="500"`) holding the present note (empty when there is none) and a save button. It is escaped by the `html` template. The value sits directly between the textarea tags, with no template indentation, so no extra whitespace shows in the field. The read-only Note entry stays as it is. Other statuses and the customer view have no form.
- **Docs**: in `docs/api.md`, add the endpoint to the table of order calls and to the error rows `invalid_input`, `too_large`, `foreign_origin`, `not_found` (order), `not_draft` and `internal_error`; reword the `not_draft` meaning, which now speaks of lines only, to cover the note too. In `README.md`, say that the note of a draft can be changed.
- **Tests**: the route tests in `test/access-gate.test.ts` walk the real route list; the explicit list of customer routes there stays as it is.

## Alternatives
- `PATCH /api/orders/:id`: rejected; the ticket names the path, and the app changes orders with `POST /api/orders/:id/<action>`.
- Turning the read-only Note entry into the form: rejected; a customer and a non-draft order still need the read-only entry, and a separate form keeps those paths unchanged.
- One `UPDATE ... WHERE status = 'draft'` without a lock: works, but then needs a second read to tell 404 from 409; `lockOrder` is what adding a line already does.

## Acceptance criteria
1. The page of a draft, seen by admin or staff, has a form whose Note field holds the present note (empty when there is none); submitting it saves the new note and redirects to the order page, which shows it.
2. `POST /api/orders/:id/note` with `{ "note": "..." }` on a draft saves the trimmed note and answers 200 with the order carrying it.
3. For a placed, shipped or cancelled order, a valid note sent by admin or staff, through the API or the form, answers 409 `not_draft` and the note stays unchanged.
4. The page of a placed, shipped or cancelled order, and every order page seen by a customer, has no note form.
5. An empty note (or one of spaces only) removes the note.
6. A request without `note`, with a `note` that is not text, with one longer than 500 characters (a `\r\n` counting as one), or with a NUL character is refused with 400 `invalid_input` and changes nothing.
7. A note of 500 characters that includes line breaks sent as `\r\n` is accepted and stored with `\n`.
8. A customer's account always gets 403 `not_allowed` on both routes, also for its own draft; for admin or staff, a valid note sent to an unknown order gives 404 `not_found`.

## Risks and rollback
- A new write route: it must stay refused for customers; the existing access-gate tests walk every route, and a test covers it.
- Concurrency with placing or cancelling: covered by the row lock.
- Two people editing the same note: the last save wins; there is no history.
- No schema change, so rollback is reverting the pull request; notes already changed keep their new text.

## Assumptions
- "The same" in criterion 2 of the ticket means the same rights and rules as the form: admin and staff only.
- An empty note is a valid change, as a note is optional on a new order.
- A missing `note` is an error rather than a removal, so an empty or mistyped request cannot erase the note.
- Invalid input is refused with 400 before the order's status is looked at, as when a line is added.
- Turning `\r\n` into `\n` applies to changing a note only; making an order stays as it is.

## Open questions
None.
