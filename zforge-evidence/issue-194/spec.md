# Add a phone number to customers (issue-194, #194)

## Problem

The order desk keeps no phone number for a customer. Staff look numbers up in their own phones, so the number is not with the customer record.

## Goals

- A customer can have a phone number, given when the customer is added through the form or the API.
- The customers page shows the number with the customer.

## Non-goals

- Checking the number: no format, digit or country-code rules (the ticket puts this out of scope).
- Changing the number of an existing customer. The app has no way to edit a customer's details today, and the ticket asks for none.
- A phone column in the CSV import. Its header line stays as it is, and imported customers have no phone.
- Showing the number on the customer's own page, the order, invoice, return or delivery pages, the orders CSV download, or in the invoice service.
- Searching or sorting by phone.

## Design

**Database.** A new migration with the next free number (`db/migrations/023_customer_phone.sql` on today's main) adds `customers.phone` as `text NOT NULL DEFAULT ''`. Existing customers get the empty text, which means "no phone", as an empty `address_line2` already means no second line. The default also keeps inserts that do not name the column working.

**Reading input.** `readCustomer` in `src/customers/store.ts` reads `phone` with `readText(fields, 'phone', 'Phone', { max: 40, optional: true })`. This gives the same rules as the other optional customer text: the value is trimmed, a missing or `null` value is empty, a value that is not text or has a NUL character is refused, and more than 40 characters after trimming is refused with `invalid_input`. The limit is counted as for the other fields (JavaScript string length). Nothing else about the content is checked.

**Store and API.** `phone` is added to the customer type, the selected columns and the insert. So `GET /api/customers`, the answer of `POST /api/customers` and the answer of the price-list call carry `phone`, always as text (`""` when there is none). The type change also touches the seed data in `src/seed.ts`, which gives no phone.

**Pages.** The add form on `/customers` gets an optional input `phone` labelled Phone with `maxlength="40"`, after Email. The table gets a column Phone after Email. A customer without a phone has an empty cell. The value is escaped like all page text.

**Docs.** The Customers section of `docs/api.md` names `phone`, its limit and that it is optional.

**Existing tests.** At least these need updating on purpose: the header list of the customers table (`test/customer-page.test.ts`), the key list of a customer in the API answer (`test/customers-last-order.test.ts`), and the shared customer fixture (`test/helpers/fixtures.ts`), which `test/price-lists-store.test.ts` passes to the typed `addCustomer` and which the type check covers.

## Alternatives

- A nullable column and `null` in the API for no phone. Not chosen: optional customer text is already stored and returned as empty text (`addressLine2`), and one rule is simpler for callers.
- A database length constraint as well as the input check. Not chosen: no other customer text has one.
- Showing the number under the name or inside the address cell instead of a new column. Not chosen: a separate column is clear and easy to read.

## Acceptance criteria

1. `POST /api/customers` with a `phone` of 1 to 40 characters answers 201 with that `phone`, and `GET /api/customers` returns it for that customer.
2. `POST /api/customers` without `phone`, or with an empty or blank one, answers 201 with `phone` equal to `""`.
3. `POST /api/customers` with a `phone` longer than 40 characters after trimming answers 400 `invalid_input` and adds no customer; a `phone` of exactly 40 characters is accepted.
4. The add form on `/customers` has an optional Phone input. A customer added through `POST /customers` with a number is stored with it, one added with an empty or missing `phone` is stored with `""`, and a `phone` longer than 40 characters is refused and adds no customer.
5. The customers page shows each customer's phone in a Phone column; markup in the value is shown as text.
6. A customer that existed before the migration has `phone` equal to `""` in the API and an empty Phone cell on the customers page.
7. The CSV import with its current header still works, and the customers it adds have no phone.

## Risks and rollback

- **Migration on existing data.** It only adds a column with a constant default: existing rows read as `""`, no backfill is needed and nothing is lost. The statement takes a short lock on `customers`.
- **API shape.** Customers in API answers gain one key. A caller that rejects unknown keys would notice.
- **Personal data.** A phone number is personal data. It is shown to the same signed-in roles that already see the customer's email and address; no access rule changes. This change adds it to no log or email; the request log takes no body or field text.
- **Rollback.** Revert the pull request. The older code ignores the column, and its inserts still work because of the default. The column and the numbers in it can stay; dropping the column would lose them and is not part of a rollback.
- **Tier.** Medium, as given. The change has a migration but is small and additive.

## Assumptions

- "The customers page" means the list at `/customers`, not the page of one customer.
- Numbers are entered only when a customer is added. Customers we have today stay without one, as the ticket says they have none.
- "No phone" is the empty text.

## Open questions

None.
