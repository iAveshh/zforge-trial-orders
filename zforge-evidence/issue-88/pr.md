# Show the city in the order list

## Why

The driver plans the tour from the order list and needs the city of each order. The list showed the customer's name only, so the driver had to open each order or customer to find the city.

## What changed

- The `/orders` page now has a `City` column after `Customer`. Each row shows the city stored on that order's customer record.
- The route loads the cities of the customers of the listed orders in one parameterized query, and gives each row its customer's city. A customer account gets only the cities of its own orders.
- The city cell is escaped like the other cells.
- The sort links are unchanged and still sort by customer, date and total.
- The JSON API, the CSV export, the shared order query and the order detail page are not changed. No schema change.

## How verified

- `bash scripts/test.sh` (type check, all TypeScript test files and the invoice-service tests): exit 0, all tests passed. This includes the new test file `test/orders-list-city.test.ts`.
- `npm run build`: exit 0.
- Manual checks: none in a browser. The page content was checked by the tests above.
- Not verified: the visual layout of the new column in a browser. Sign-in as each role was tested through the test helpers, not by hand.

Acceptance criteria:

- AC1: test/orders-list-city.test.ts "shows a City header after the Customer header for the admin" - passed
- AC2: test/orders-list-city.test.ts "shows each order row with the city of its customer, escaped" - passed
- AC3: test/orders-list-city.test.ts "shows the City header and only the own city to a customer" and "shows the City header to a staff account" - passed
- AC4: test/orders-list-city.test.ts "shows each order row with the city of its customer, escaped" (checks the `<` and `&` escaping) - passed
- AC5: the existing tests test/orders.test.ts, test/orders-csv.test.ts and test/access-customer.test.ts pass, and the JSON and CSV code paths are not changed - passed
- AC6: test/sort.test.ts and the existing list tests pass; the sort logic is unchanged - passed
- AC7: bash scripts/test.sh and npm run build - passed

## Risk and rollback

Low risk: one route and one page, read-only, no schema or data change. Rollback: revert the commit; nothing is stored.

## Out of scope

The order detail page, the customer pages, the new-order form, the JSON API, the CSV export, the invoices, and sorting or filtering by city.
