# Show the customer's address on the invoice page

## Why

The invoice page showed only the customer's name, so checking where the goods go meant opening the customers page.

## What changed

The invoice page shows the customer's address below the name, one part per line, built from the same lines as the printed invoice. An empty second address line is left out. The country is shown in capital letters, as the carrier asks. The printed invoice and the returns print are unchanged.

The capital letters were added to the ticket after the spec was approved, and the spec was not revised. Its design says the page and the print show the same address; they now differ in the casing of the country. Please confirm that this is what you want.

## How verified

The test script and the build passed. There was no manual check in a browser.

- AC1: test/invoices.test.ts, "shows the name and each part of the address on its own line" - passed
- AC2: test/invoices.test.ts, "leaves no gap for an empty second address line" - passed
- AC3: test/invoices.test.ts, "shows HTML characters in the name and the address as text" - passed
- AC4: test/access-pages.test.ts, "shows the open invoice with no pay form and no pay button", and test/access-ownership.test.ts, "shows its own invoice and answers another customer’s invoice as an unknown one, on the page and the print" - passed

The capital letters on the page and the unchanged casing on the printed papers are also covered by tests, which passed.

## Risk and rollback

Small display change with no migration or API change. The page shows the customer's current address. Revert the commit to roll back.

## Out of scope

The printed invoice, the invoice service, and a separate or stored delivery address.
