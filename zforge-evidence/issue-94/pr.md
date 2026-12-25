# Search the order list by customer

## Why
Staff look for a customer's order by eye in the full order list. A text search by customer name on the list removes
that step.

## What changed
`GET /orders` takes an optional `customer` query value and shows only the orders of customers whose name contains it,
ignoring letter case. The value is trimmed, an empty value means no filter, and when the parameter is repeated the
first value is used. A text field above the list does the same search when submitted and keeps the searched text
after the page reloads. The column sort links keep the search, with the search text URL-encoded.

The search is applied in the same query as the existing customer restriction, so a customer account sees only its own
matching orders and never another customer's. The name match uses a parameterised `ILIKE` with the LIKE wildcards in the
search text escaped, so `%`, `_` and `\` match literally. The API list and the CSV export are unchanged.

## How verified
- `bash scripts/test.sh` (type check and the full test suite) passed on the branch head, and `npm run build` exited 0.
- Manual checks: none in a browser. The search form's submission is a plain HTML GET form and was verified by its markup
  in the tests, not by clicking it.
- Not verified: how the search field and sort links look on screen, and the behaviour of very long search text beyond
  the 100-character browser hint (the server accepts any length and matches fewer rows).

- AC1: test/orders.test.ts "order list customer search" > "shows only the matching orders on the staff list" - passed
- AC2: test/orders.test.ts "order list customer search" > "finds the customers whose name contains the text, ignoring letter case" - passed
- AC3: test/orders.test.ts "order list customer search" > "shows the trimmed search text in the search field, escaped", and the form markup checked in test/access-pages.test.ts "the customer view of the pages" - passed
- AC4: test/orders.test.ts "order list customer search" > "shows the full list for an empty or spaces-only search" - passed
- AC5: test/orders.test.ts "order list customer search" > "matches a literal percent sign, underscore and backslash" - passed
- AC6: test/orders.test.ts "order list customer search" > "keeps the search in each sort link, escaped" and "keeps the search when the list is sorted" - passed
- AC7: test/orders.test.ts "order list customer search" > "keeps a customer account to its own orders under a search" - passed
- AC8: test/orders.test.ts "order list customer search" > "uses the first customer value when the parameter is repeated" - passed
- AC9: test/orders.test.ts "order list customer search" > "leaves the API list and the CSV export whole under a customer search" - passed

## Risk and rollback
Customer data exposure is the main risk: the search is combined with the customer restriction by AND, and a test (AC7)
covers a customer searching for another customer's name. No database change or migration and no new dependency.
Rollback is a plain revert of the change.

## Out of scope
Searching by order number, searching by other fields (status, product, dates, delivery), remembering the search between
visits, and any change to `/api/orders` or the CSV export.
