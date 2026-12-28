# Show the number of customers on the customers page

## Why
The customers page did not say how many customers there are, so people counted the rows by hand.

## What changed
The customers page now shows the number of customers above its table.

- It reads like "12 customers".
- With one customer it reads "1 customer", and with none "0 customers".
- The number is the same when the list is sorted by city.
- The README now mentions the number.

## How verified
The full test run and the build passed. A review and a security review of the changes found nothing to fix. Nobody looked at the page in a browser.

- AC1: Test "says 0 customers, 1 customer, then the plural (AC1 to AC4)" - passed
- AC2: Test "says 0 customers, 1 customer, then the plural (AC1 to AC4)" - passed
- AC3: Test "says 0 customers, 1 customer, then the plural (AC1 to AC4)" - passed
- AC4: Test "says 0 customers, 1 customer, then the plural (AC1 to AC4)" - passed
- AC5: Test "leaves the overview and the API unchanged (AC5)" - passed

## Risk and rollback
- Low risk: one line of text on one page. No data, query or access rule changed.
- If the page later gets search or paging, the number must come from the total, not the shown rows.
- **Not checked:** how the line looks in a browser. Tests check the page content, and the style is the one the products page uses.
- **To undo:** revert the change. No data needs to be restored.

## Out of scope
The overview page, the customers API, the customers-per-country table and the sort by city are unchanged.
