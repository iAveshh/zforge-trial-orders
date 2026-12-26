# Show the customer's address on the invoice page

## Why

The invoice page showed only the customer's name, so checking where the goods go meant opening the customers page.

## What changed

The invoice page shows the customer's address below the name, one part per line, built from the same lines as the printed invoice. An empty second address line is left out. The country is shown as stored, not in capital letters.

## How verified

The test script and the build passed. There was no manual check in a browser.

- AC1: test/invoices.test.ts, "shows the name and each part of the address on its own line" - passed
- AC2: test/invoices.test.ts, "leaves no gap for an empty second address line" - passed
- AC3: test/invoices.test.ts, "shows HTML characters in the name and the address as text" - passed
- AC4: test/access-pages.test.ts, "shows the open invoice with no pay form and no pay button", and test/access-ownership.test.ts, "shows its own invoice and answers another customer’s invoice as an unknown one, on the page and the print" - passed

Not met and not covered by these lines: the ticket now also asks for the country in capital letters, as the carrier asks. That was added after the spec was written.

## Risk and rollback

Small display change with no migration or API change. The page shows the customer's current address. Revert the commit to roll back.

Awaiting a decision before deploy: whether to add the country in capitals to this change or to a follow-up. Merging as it is would not meet the ticket in full.

## Out of scope

The printed invoice, the invoice service, and a separate or stored delivery address.
