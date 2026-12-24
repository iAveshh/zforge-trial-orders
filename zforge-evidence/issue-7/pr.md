# Add a page for each customer with their orders

## Why

To see what a customer ordered, staff searched the order list by eye. Each customer now has a page of their own with their details and orders.

## What changed

- `GET /customers/:id` shows the customer's name, email and address, and a table of all their orders, newest first. Each order links to its page. A customer without orders sees "This customer has no orders.". An unknown id gets the normal "Not found" page.
- The customer names on `/customers` link to the customer's page. The address column now comes from one shared helper; its output is unchanged.
- `listOrdersOfCustomer` in `src/orders/store.ts` runs the existing order summary query with a filter on the customer and the same ordering as the orders list.
- The customer lookup and the order list run concurrently on the new route.
- No schema change, no migration, no new dependency, no change to `/api/customers` or `/orders`.

## How verified

Tests run (`bash scripts/test.sh`: typecheck, vitest, and the pytest suite in `invoice-service`), and `npm run build`. Final run on the tree committed as `c2495de`: 115 vitest tests and 20 pytest tests passed, typecheck and build passed. The workflow's own run before the review is in `test-output.txt`.

- AC1: test/customer-page.test.ts "shows the name, the email and the address without a stray separator" (status 200 and HTML) - passed
- AC2: test/customer-page.test.ts "shows the name, the email and the address without a stray separator" - passed
- AC3: test/customer-page.test.ts "shows the name, the email and the address without a stray separator" - passed
- AC4: test/customer-page.test.ts "lists the orders of the customer newest first, each linked to its order" - passed
- AC5: test/customer-page.test.ts "shows only the orders of this customer" - passed
- AC6: test/customer-page.test.ts "lists the orders of the customer newest first, each linked to its order" - passed
- AC7: test/customer-page.test.ts "links each customer name to its page" - passed
- AC8: test/customer-page.test.ts "says so when the customer has no orders" - passed
- AC9: test/customer-page.test.ts "answers 404 for a customer that does not exist" - passed
- AC10: test/customer-page.test.ts "answers 404, not 500, for the id %s" (abc, 0, 01, above MAX_ID) - passed
- AC11: the existing suite (`bash scripts/test.sh`, all 12 vitest files and the pytest suite) - passed
- AC12: `bash scripts/test.sh` exit 0 - passed
- AC13: `npm run build` exit 0 - passed

Review: a `/code-review` pass found no defects. A cleanup pass shared the address helper and ran two reads concurrently; a change to the order page module was reverted, since order pages are out of scope. Security review: manual, see `security.md` (the `/security-review` skill was denied in this session).

Not verified: a keyboard check of the links and a before/after screenshot of the customers list and the new page. No browser or running service was used in this run.

## Risk and rollback

Read-only page; no data is written and no schema changes. Values on the page go through the same template helper as the existing pages. A test covers a customer name containing HTML (the spec's mitigation); the address is not covered by a separate escaping test. Rollback: revert the commits on this branch.

## Out of scope

Changing a customer (editing or deleting), a JSON API for one customer, changes to the orders list, order pages, invoices or products, and paging or filtering the customer's orders. Follow-up: a database index on `orders (customer_id, created_at DESC, id DESC)` if the customer page gets slow as orders grow.

🤖 Generated with [Claude Code](https://claude.com/claude-code)
