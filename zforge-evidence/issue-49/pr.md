# Sign-in gate and customer rights on orders

## Why

Accounts have roles, but no route checked them: every page and API call reached the order desk without a sign-in, and a customer account could do everything an admin can. This change puts one sign-in gate in front of the whole application, and lets a customer see and change only its own orders, invoices and returns.

## What changed

- One session gate in `src/app.ts`, for every method and every route. Without a live session a page redirects to `/sign-in` and an `/api/` call answers 401 `sign_in_required`. Only `GET /health`, `GET /sign-in`, `POST /sign-in`, `POST /api/sign-in` and `POST /api/sign-out` are open, and only as exact method and path pairs.
- A deny-by-default customer rule: a customer may call ten listed routes (the overview, which redirects to `/orders`; the order list and page; the invoice page and print; the return print; `GET /api/me`; the order list API and CSV; the returns of an order). Every other route, known or unknown, answers 403 `not_allowed` to a customer. Customers have no route that changes data.
- Ownership checks in the handlers, before any call to the invoice service. An order, invoice or return of another customer answers the same 404 `not_found` with the same text as an unknown id of that kind.
- The customer view of the order, invoice and returns pages: no add-line form, no action or pay form, no refund control, no e-mail section, no product list, and no "New order" link. The navigation shows only "Orders", and error pages have no overview link.
- Admin and staff accounts are unchanged apart from the gate itself.
- Documentation: the access rule in `README.md` and `docs/api.md`, and the first-start settings `ADMIN_EMAIL` and `ADMIN_PASSWORD` in the README.
- No schema change and no migration.

## How verified

The full test command (`bash scripts/test.sh`, which includes the type check) and `npm run build` both pass. The suite runs twice: once as admin, and once with a staff session for the existing route tests. The acceptance criteria are covered by these tests, all of which pass:

- AC1: test/access-gate.test.ts "sends every route of the real route list to sign-in or 401, with every spelling" and "answers an unknown path the same way: 401 under /api/, 303 for a page" - passed
- AC2: test/access-gate.test.ts "keeps GET /sign-in and POST /sign-in open", "keeps POST /api/sign-in open", "answers POST /api/sign-out 204 with no session", "answers POST /api/sign-out 204 and deletes the session of a cookie", "answers GET /health 503 down within 5 s when the database is down, and does no session lookup" - passed
- AC3: test/staff-session.test.ts "answers every GET route, in every spelling, the same for a staff session as for an admin session" and "never answers a staff session 401 or 403, on any route, except POST /api/accounts (an admin-only rule)"; plus the full test run with a staff session - passed
- AC4: test/access-ownership.test.ts "lists only its own orders in the API, and its own orders only in the CSV (criterion 4)" - passed
- AC5: test/access-ownership.test.ts "shows its own order, and answers another customer's order exactly as an unknown one (criterion 5)", "answers the returns of its own order, and another customer's order as an unknown one (JSON, whole)", "shows its own invoice and answers another customer's invoice as an unknown one, on the page and the print", "shows its own return print and answers another customer's return as an unknown one" - passed
- AC6: test/access-customer.test.ts "answers 403 not_allowed to every route that changes data, in every spelling, and changes no row" and "answers 403 not_allowed to the named writes, on its own order and on another customer's order" - passed
- AC7: test/access-customer.test.ts "answers 403 not_allowed to every read route that is not in the customer list, in every spelling" and "answers an unknown path, and the spellings of the open routes, 403 not_allowed to a customer" - passed
- AC8: test/access-pages.test.ts "redirects a customer's overview to its orders (criterion 8)", "shows the orders list with no New order link and no form", "shows each of its orders with no action, no product list and no e-mail section, and keeps the warehouse", "shows the open invoice with no pay form and no pay button", "shows the navigation of its own pages and of an error page with the Orders link only, and no overview link" - passed
- AC9: test/access-ownership.test.ts "answers its own account as 200 with email, role customer and its customer id (criterion 9)" - passed
- AC10: test/access-gate.test.ts "answers a request with a session of an expired row like one with no session" - passed
- AC11: test/access-gate.test.ts "answers a foreign Origin on a POST 403 before the session check, and creates no row", "answers the body checks before the session check, for a caller with no cookie", "answers a foreign Origin 403 before anything else, also with a session", "answers a body that is too large 413 and a malformed one 400 before the session check, with a session too" - passed
- AC12: test/accounts.test.ts "names the open routes in both files" and the docs as read in the review - passed

Manual checks: none. The change was read by hand against the spec and the security checklist (see the review and security evidence).

Not verified: the pages in a real browser; the live invoice service and payment provider (the tests use a stub service); the deploy check against the sandbox, which runs in the deploy stage; the AI reviewer's findings.

## Risk and rollback

High tier: the gate covers every route, and it decides which orders and invoices each customer sees. Rollout needs `ADMIN_EMAIL` and `ADMIN_PASSWORD` set on the first start; with no account nobody can sign in. Rollback is a code revert of the gate and the route files. No data changes, so no migration rollback is needed. Reverting reopens every route to anyone who can reach the application, as before.

## Out of scope

Orders placed by customers; any change to the order, invoice, return or refund rules; the admin page; sign-in and sign-out flow changes; and any product, customer, warehouse, price list, transfer, report or e-mail view for customers. The navigation shown to an anonymous visitor on open pages is unchanged; it shows page names only and the gate refuses each of them.
