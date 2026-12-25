# Sign-in gate and customer rights on orders

## Why

The roles from the earlier account work had no effect: every page and API call reached the order desk without a sign-in, and a customer account could do everything an admin can. This change puts one sign-in gate in front of the whole application and limits a customer account to its own orders, invoices and returns.

## What changed

- One gate in `src/app.ts` for every request. The open routes are `GET /health`, `GET /sign-in`, `POST /sign-in`, `POST /api/sign-in` and `POST /api/sign-out`. Every other request needs a live session. A page without one goes to `/sign-in`. An API call answers 401 `sign_in_required`, including an unknown `/api/` path.
- The session is looked up once per request and gives the account to the handlers. An expired session counts as none.
- A `customer` account may call only the listed read routes: its overview redirects to `/orders`, its order list, CSV, order page, returns list, invoice page and print, return print, and `GET /api/me`. Every other route answers 403 `not_allowed`, so a route added later is refused to customers until it is listed.
- Each listed handler checks that the order, invoice or return belongs to the customer before any other service is called. A foreign id gets the same 404 text as an unknown id.
- The customer view of the order, order list, invoice and error pages has no action or pay forms, no product list, no e-mail section, and no "New order" link. The navigation shows "Orders" only.
- Admin and staff accounts are not restricted by this change.
- The README and the API documentation state the new rule, the open routes and the first-start setting of the admin account.

## How verified

- `bash scripts/test.sh` (type check, API and page tests, invoice service tests): passed.
- `npm run build`: passed.
- The route tests enumerate the real route list that `createApp` builds, and each route is tried with HEAD, PUT, a trailing slash and a query string.
- The staff run of the existing route tests uses a staff session, in a second test project.
- Manual check: the README and `docs/api.md` were read against the spec's Errors table and rule. Passed.
- Not verified: the sandbox deploy and any browser run of the customer pages on a live server. The deploy is run by the workflow after this change is verified.

- AC1: `test/access-gate.test.ts` "sends every route of the real route list to sign-in or 401, with every spelling" and "answers an unknown path the same way: 401 under /api/, 303 for a page" - passed
- AC2: `test/access-gate.test.ts` "keeps GET /health open: it answers 200 or 503 as it does today", "keeps GET /sign-in and POST /sign-in open", "keeps POST /api/sign-in open", "answers POST /api/sign-out 204 and deletes the session of a cookie", and "answers GET /health 503 down within 5 s when the database is down, and does no session lookup" - passed
- AC3: `test/staff-session.test.ts` "answers every GET route, in every spelling, the same for a staff session as for an admin session" and "never answers a staff session 401 or 403, on any route, except POST /api/accounts (an admin-only rule)", plus the staff run of the existing route tests - passed
- AC4: `test/access-ownership.test.ts` "lists only its own orders in the API, and its own orders only in the CSV (criterion 4)" - passed
- AC5: `test/access-ownership.test.ts` "shows its own order, and answers another customer’s order exactly as an unknown one (criterion 5)", "answers the returns of its own order, and another customer’s order as an unknown one (JSON, whole)", "shows its own invoice and answers another customer’s invoice as an unknown one, on the page and the print", and "shows its own return print and answers another customer’s return as an unknown one" - passed
- AC6: `test/access-customer.test.ts` "answers 403 not_allowed to every route that changes data, in every spelling, and changes no row" and "answers 403 not_allowed to the named writes, on its own order and on another customer’s order" - passed
- AC7: `test/access-customer.test.ts` "answers 403 not_allowed to every read route that is not in the customer list, in every spelling" and "answers an unknown path, and the spellings of the open routes, 403 not_allowed to a customer" - passed
- AC8: `test/access-pages.test.ts` "redirects a customer’s overview to its orders (criterion 8)", "shows the orders list with no New order link and no form", "shows each of its orders with no action, no product list and no e-mail section, and keeps the warehouse", and "shows the navigation of its own pages and of an error page with the Orders link only, and no overview link" - passed
- AC9: `test/access-ownership.test.ts` "answers its own account as 200 with email, role customer and its customer id (criterion 9)" - passed
- AC10: `test/access-gate.test.ts` "answers a request with a session of an expired row like one with no session" - passed
- AC11: `test/access-gate.test.ts` "answers a foreign Origin on a POST 403 before the session check, and creates no row", "answers the body checks before the session check, for a caller with no cookie", and "answers a body that is too large 413 and a malformed one 400 before the session check, with a session too" - passed
- AC12: manual check of `README.md` and `docs/api.md` against the spec's rule and Errors table - passed

## Risk and rollback

- Risk tier is high: the change gates every route and decides which order, invoice and return a customer sees.
- Lockout on rollout: with no account, nobody can sign in. The first account comes from `ADMIN_EMAIL` and `ADMIN_PASSWORD` on the first start, as the README now says.
- A route the gate does not reach would be open. The gate tests run over the real route list, so a new route falls under them.
- Rollback: revert `src/app.ts`, the route files and the pages. No data changes and no migration, so no data rollback is needed. Reverting reopens every route to anyone who can reach the application.
- Open for the human reviewer: the staff test run uses a hand-typed list of route test files, so a new route test file is not run with a staff session until it is added; and a request with a foreign Origin, a refused body or a session cookie still does one session lookup for its error page.

## Out of scope

- Orders placed by customers: a customer cannot create, change, cancel, place, ship, invoice, pay or return anything.
- Admin-only rules beyond the existing account-creation rule, and the admin page.
- Changes to sign-in, sign-out, password rules, session lifetime, the schema, or any migration.
- A customer view of products, prices, customers, warehouses, transfers, reports or e-mails.
