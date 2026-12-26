# Add a phone number to customers

## Why

Staff look customer phone numbers up in their own phones. The number should be with the customer record.

## What changed

- A new migration adds a phone to customers. Customers that exist today have the empty text, which means no phone.
- The add form and the API accept an optional phone of at most 40 characters after trimming. Its content is not checked.
- Customers in API answers carry the phone, and the customers page shows it in a Phone column after Email.
- The API documentation names the new field.
- The City column and sorting by city on the default branch are kept. Existing tests that list the customer keys or table headers now include the phone.

## How verified

The type check, the app tests, the invoice service tests and the build pass. No manual check in a browser was done.

- AC1: test/customer-phone.test.ts, "stores and returns" - passed
- AC2: test/customer-phone.test.ts, "answers an empty phone for" - passed
- AC3: test/customer-phone.test.ts, "refuses and adds no customer", "stores and returns" with 40 characters, "trims the value before counting it" - passed
- AC4: test/customer-phone.test.ts, "has an optional Phone input after Email", "stores a number given in the form and shows it", "stores no phone and shows an empty cell", "refuses a number of 41 characters and adds no customer" - passed
- AC5: test/customer-phone.test.ts, "stores a number given in the form and shows it", "shows markup in the number as text"; test/customer-page.test.ts, header order test - passed
- AC6: test/customer-phone-migration.test.ts, "gives existing customers, and inserts that do not name it, an empty phone"; test/customer-phone.test.ts, "gives a customer stored without one an empty phone", "shows an empty cell for a customer stored without a phone" - passed
- AC7: test/customer-phone.test.ts, "still takes its header and adds customers without a phone" - passed

## Risk and rollback

The migration only adds a column with an empty default. Customers in API answers gain one key. A phone number is personal data and is shown to the roles that already see the customer's email and address. To roll back, revert the pull request; the column can stay, because older code works with it.

## Out of scope

- Checking the number.
- Changing the phone of an existing customer: the app cannot edit customer details, so customers we have today cannot be given a number.
- A phone column in the CSV import.
- Showing the phone on the single-customer page, orders, invoices, returns or downloads.
- Searching or sorting by phone.
