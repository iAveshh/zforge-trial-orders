# Show the last order next to each customer

## Why

Sales wants to call customers who have not ordered for a while, and the customers page said nothing about orders. About 10,000 customers from the old system arrive next month, too many to open one by one.

## What changed

The customers page has a new last column, Last order. It shows the UTC day of each customer's most recently created order, linked to that order, or none for a customer without orders. On equal creation times the higher order id wins. Orders of every status count, including draft and cancelled ones. One query reads the newest order of all customers for the whole page. There is no schema, API, dependency or configuration change.

## How verified

The type check, the application tests, the invoice service tests and the build passed on the branch with the default branch merged in. An earlier recorded run failed on one test that the default branch had added and has since reverted. A security review by reading the diff found nothing to fix.

- AC1: test/customer-page.test.ts "shows the header cells Name, Short, Email, Address, Last order in that order" - passed
- AC2: test/customers-last-order.test.ts "gives each customer the order created last, not the one with the highest id", "takes the higher id on equal creation times" and "shows the UTC day of the newest order, linked to that order" - passed
- AC3: test/customers-last-order.test.ts "shows none, without a link, for a customer without orders" - passed
- AC4: test/customers-last-order.test.ts "never shows the order of another customer" - passed
- AC5: test/customers-last-order.test.ts "counts a draft order when it is the newest" and "counts a cancelled order when it is the newest" - passed
- AC6: test/customers-last-order.test.ts "reads the last orders with one query, however many customers there are" - passed
- AC7: test/customers-last-order.test.ts "keeps the order of the rows, the add form and the API answer", with the existing tests in test/customer-page.test.ts - passed
- AC8: test/access-customer.test.ts "answers 403 not_allowed to every read route that is not in the customer list, in every spelling" - passed

Not verified: the load time of the page with about 10,000 customers, and the visual layout of the page.

## Risk and rollback

A recent draft or cancelled order makes a customer look active, which affects whom Sales calls. The recorded answer on the pull request is to keep counting every status.

Customers imported from the old system will show none, even if they ordered there recently; the recorded answer is that this is right and no old order history is brought over. The page already lists every customer on one page and will be long with about 10,000 of them; paging is left to a separate ticket. The new query reads all orders once per page view.

Rollback is a revert of the change. No data is touched.

## Out of scope

Sorting or filtering by the last order, paging or searching the customers page, and importing the old address book or order history.
