# Add a phone number to customers

## Why

Staff look customer phone numbers up in their own phones. The number should be with the customer record.

## What changed

Planned, not built yet:

- A new migration adds an optional phone to customers. Customers that exist today have none.
- The add form and the API accept a phone of at most 40 characters.
- The customers page shows it in a new Phone column.
- The API documentation names the new field.

## How verified

Not built yet. The plan is to add tests for the migration, the API, the form, the customers page and the CSV import, then run `bash scripts/test.sh` and `npm run build`.

## Risk and rollback

The migration only adds a column with an empty default. Customers in API answers gain one key. A phone number is personal data and is shown to the roles that already see the customer's email and address. To roll back, revert the pull request; the column can stay, because older code works with it.

## Out of scope

- Checking the number.
- Changing the phone of an existing customer: the app cannot edit customer details, so customers we have today cannot be given a number.
- A phone column in the CSV import.
- Showing the phone on the single-customer page, orders, invoices, returns or downloads.
