# Sign-in: rights on orders (issue-49, #49)

## Why

Issue 48 gave accounts roles, but no route checks them yet. The ticket asks for one sign-in gate for the whole application and for customers to see and change only their own orders and invoices.

## What changed

Planned: one session gate in `src/app.ts` (pages redirect to `/sign-in`, `/api/` calls answer 401 `sign_in_required`, `/health` and signing in stay open); a deny-by-default list of the routes a customer may call, with ownership checks (another customer's object answers 404 `not_found`); the customer view of the order and invoice pages without action forms. No migration.

## How verified

Not built yet. The plan is tests written first, one per acceptance criterion of the spec, with an admin, a staff account and two customer accounts, plus the full `bash scripts/test.sh`.

## Risk and rollback

High tier. The gate covers every route. Rollout needs `ADMIN_EMAIL` and `ADMIN_PASSWORD` on the first start, or nobody can sign in. Rollback is a code revert; no data changes.

## Out of scope

Orders placed by customers, changes to the order, invoice, return or refund rules, the admin page (issue 50), and any product, customer, warehouse, price list or report view for customers.
