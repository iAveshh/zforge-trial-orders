# Customer prices on the web

## Why

The office could only change price lists, and the price list of a customer, through the API. This change adds pages in the browser for both, with prices shown and entered in money.

## What changed

- `/price-lists` lists every price list, each linked to its page, and has a form that adds a list by name.
- `/price-lists/:id` shows every product with its normal price beside the price on this list, both in money (for example `5.90`), or a dash when the list has no price. A form sets the price of one product on the list from an amount in money.
- The customer page (`/customers/:id`) shows the customer's price list in a select with every list and a "No price list" option, and saves the choice.
- A "Price lists" link sits in the navigation between Products and Customers.
- The customers list, the API routes and their validation, and the order price calculation are unchanged. The schema is unchanged.

## How verified

- AC1: test/price-list-pages.test.ts "lists each price list as a link, with a form to add one" - passed
- AC2: test/price-list-pages.test.ts "adds the list and goes back to the price lists" and "shows the error page for a name another list has, and adds nothing" - passed
- AC3: test/price-list-pages.test.ts "shows the normal price and the list price in money, and a dash for a product not on the list" and "lists every product, not only those with a list price" - passed
- AC4: test/price-list-pages.test.ts "sets the price in money and goes back to the list", the refused-amount cases (text, three decimals, empty, above the limit) that change nothing, and "answers 404 for an unknown product, and changes nothing" - passed
- AC5: test/price-list-pages.test.ts "answers 404 for an unknown list" - passed
- AC6: test/customer-page.test.ts "offers no price list and every list in a select on the customer page", "selects the current list of the customer, or no price list", and "gives the customer the chosen list, and clears it with an empty choice" - passed
- AC7: test/price-list-pages.test.ts "links to the price lists from the navigation of every page" - passed
- AC8: test/price-lists.test.ts and test/price-lists-store.test.ts (existing API tests) pass unchanged; test/customer-page.test.ts "keeps the customers list without a price list column" - passed
- AC9: `bash scripts/test.sh` and `npm run build` both exit 0 - passed

Also checked: a list name containing markup is shown escaped; a non-numeric product id or customer choice is refused and changes nothing; a customer form post without the price list field is refused and keeps the current list; a form posted from another site is refused by the existing origin check. The code review and the security review (review.md and security.md in the evidence) found no blocking issue.

Manual checks: an end-to-end run against the running app, over HTTP and in the browser, with screenshots (zforge-evidence/issue-36/review-e2e.md and review-e2e-1.png to review-e2e-3.png), covered the acceptance criteria. That run was made before the fix for a customer form post without the price list field; the fix is covered by the test named above.

Not verified: a run against a real database outside the test database.

## Risk and rollback

The change adds routes, pages and one navigation link. All values go through the existing escaping template, and all queries use bound parameters. The pages have no login, as every other page in the app. Reverting the change restores the previous behaviour. The schema is unchanged, so no data needs to move.

## Out of scope

- Deleting price lists.
- A price list column or select in the customers list.
- Removing a price from a list in the browser.
- Any change to the API, its routes or its validation.
- Any change to how order prices are computed.
