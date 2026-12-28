# Say so when a product search finds nothing

## Why
An empty table after a search looks like a broken page.

## What changed
A product search that finds nothing now says so, and repeats what was searched for.

- The message reads `No products found for "<search>"`.
- The empty table is not shown then.
- The count line, search box and add form stay.
- With no search, or with results, the page looks as before.
- An existing count test now accepts the message where the table used to start.

## How verified
The test script (type check and tests) and the build passed. The page tests cover the message and the unchanged cases. No browser, screenshot or accessibility tool check was done. The message is a plain text paragraph.

- AC1: says no product was found, for the trimmed text, without a table - passed
- AC2: says no product was found, for the trimmed text, without a table - passed
- AC3: shows markup in the search text as text in the message - passed
- AC4: shows the table and no message when the search finds products - passed
- AC5: shows the table and no message with no search or only spaces; keeps the empty table with no search or only spaces - passed

## Risk and rollback
- Low risk: only what the products page displays changes.
- **Not checked:** how the message looks in a browser. Page tests check its content only.
- **To undo:** revert the pull request. No data needs restoring.

## Out of scope
The products API and the other pages.
