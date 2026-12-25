# Sign-in: rights on orders (issue-49, #49)

## Problem

The roles from issue 48 have no effect yet. Every route still works without a sign-in: any page or API call reaches the order desk, and a customer account could do everything an admin can. The ticket asks for one gate for the whole application (a sign-in for everything except `/health` and signing in), and for customers to see and change only their own orders and invoices.

## Goals

- Without a live session, every page redirects to `/sign-in` and every `/api/` call answers 401 `sign_in_required`. Only `GET /health`, `GET /sign-in`, `POST /sign-in`, `POST /api/sign-in` and `POST /api/sign-out` stay open.
- `admin` and `staff` accounts can do everything they can do today, with no new restriction.
- A `customer` account sees its own orders and their invoices and returns, in the API and on the pages, and nothing else.
- An order, invoice or return of another customer answers 404 `not_found`, as if it did not exist.
- A `customer` account changes nothing: every call that would change data answers 403 `not_allowed`.

## Non-goals

- Orders placed by customers (the ticket puts this out of scope): a customer cannot create, change, cancel, place, ship, invoice, pay or return anything.
- Role checks for admin-only actions beyond the existing `POST /api/accounts` rule of issue 48. The admin page is issue 50.
- Changing the sign-in or sign-out flow, password rules, session lifetime, the `accounts`, `sessions` or `customers` tables, or any migration. This change adds no migration.
- Changing the order, invoice, return or refund rules, the invoice service or the payment provider.
- Per-customer product, price list or warehouse views. Customers see none of these.

## Design

No schema change. The session already gives `role` and `customerId` (issue 48, `findSessionAccount`).

Gate (in `src/app.ts`, in the one place that routes every request):

1. The request's `session` cookie value (already read into `Context.session` by issue 47) is looked up once with `findSessionAccount`; the result is `context.account` = `{ id, email, role, customerId }` for a live session, or undefined. An expired session counts as none. No second lookup happens in the same request, and `/api/me` and `/api/accounts` read `context.account` instead of looking it up again.
2. The order of checks is the one issue 48 set for `POST /api/accounts`: foreign `Origin` (403 `foreign_origin`) and body checks (413 `too_large`, 400 `invalid_input`) first, then the session gate, then the route lookup, then the role. The session gate runs before the "route not found" answer, so an unknown path gets the same answer as a known one when nobody is signed in.
3. Open routes, reachable without a session: `GET /health`, `GET /sign-in`, `POST /sign-in`, `POST /api/sign-in`, `POST /api/sign-out`. Sign-out answers 204 with or without a session, so it reveals nothing.
4. Any other request without a session: a page (any path not beginning with `/api/`) answers 303 to `/sign-in`; a path beginning with `/api/`, including an unknown one, answers 401 `sign_in_required`.
5. A `customer` account is allowed only the routes in the list below. Every other route, known or unknown, answers 403 `not_allowed` (deny by default: a route added later is refused to customers until it is listed here). No data-changing route is in the list. Sign-out is open to everyone and is not in the list.
   - Pages: `GET /` (redirects to `/orders`, see below), `GET /orders`, `GET /orders/:id`, `GET /invoices/:id`, `GET /invoices/:id/print`, `GET /returns/:id/print`.
   - API: `GET /api/me`, `GET /api/orders`, `GET /api/orders.csv`, `GET /api/orders/:id/returns`.
   - There is no invoice API today: invoices are reached through the pages above only, and this change adds none.
   - The `/` page of an admin or staff account is unchanged. For a customer it redirects to `/orders`, because the overview shows counts for the whole business.
6. Ownership for a customer, checked in the handler of each listed route before any call to another service: an order belongs to the customer when its `customerId` equals the account's `customerId`. An invoice and a return belong to the order they are of. The invoice and credit-note print pages look up the owner first, so a foreign id never reaches the invoice service. Any object of another customer answers 404 `not_found`, the same answer as an unknown id, on the page and the API. The list routes return only the customer's own orders, and the CSV holds only those rows.
7. A customer's order page is built without the product list and without any form (`GET /orders/:id` skips `listProducts` for a customer, and `orderPage` receives no add-line form). The pages for invoices and returns show no pay, refund, resend or other action form. The navigation shows only "Orders" for a customer, and no link to other pages. Hiding a form with CSS is not enough.
8. Admin and staff accounts: no new check on any route. The rule in 5 and 6 applies only to `customer`.

Code:

- `src/http/router.ts`: a route definition can state `customerAllowed: true` for the listed routes, so the list sits next to each route. (Alternative: one list in `src/accounts/access.ts`; the builder picks one and keeps the rule in one place.)
- `src/app.ts`: session lookup into `context.account`, open-route list, the redirect and 401 of step 4, the customer check of step 5. `send()` is unchanged.
- `src/accounts/access.ts` (new): the open-route list and the customer rule, so the rule is tested without HTTP.
- `src/orders/routes.ts`, `src/orders/store.ts`, `src/orders/csv.ts`: list and CSV filtered by `customerId` for a customer; the single-order page and returns list check ownership.
- `src/invoices/routes.ts`, `src/returns/routes.ts`, `src/returns/print.ts`: ownership through the order.
- `src/orders/pages.ts`, `src/invoices/pages.ts`, `src/web/layout.ts`, `src/web/overview.ts`: the customer view (no action forms, only the Orders link, `/` redirects).

Tests: the existing suite calls the API without a session, so the test helper signs in a test admin before each call; the new tests are written first, one per acceptance criterion below, with two customer accounts and their orders.

Docs:

- `docs/api.md`: the sentence "Only `GET /api/me` and `POST /api/accounts` require a session" is replaced by the rule of this change (every route needs a session except the open list; a customer sees only its own orders, invoices and returns; a customer's other calls answer 403 `not_allowed`). The Errors table lists `sign_in_required` for every route, `not_allowed` for customer calls, and `not_found` for another customer's objects.
- `README.md` (line 5): the sentence that says anyone who can reach the application can use the other routes is replaced by the same rule.
- `README.md` settings table (`ADMIN_EMAIL`, `ADMIN_PASSWORD`, lines 43-44): one sentence says that both must be set on the first start, because with no account nobody can sign in once the gate is on.

## Alternatives

- Gate each route file on its own: rejected. Many routes could be forgotten; one gate in `src/app.ts` with deny-by-default for customers is easier to check.
- Hide other customers' orders as 403 instead of 404: rejected, the ticket asks for 404 "as if it did not exist", which also avoids telling a customer that an order id exists.
- Row-level security in Postgres: rejected for this part. It would need a session setting on every query; the handler checks are simpler and tested directly.
- Give customers a read-only product catalogue: rejected, the ticket does not ask for it and "nothing else" is the rule.

## Acceptance criteria

1. Without a session, `GET /orders` (and any other page not under `/api/`) answers 303 to `/sign-in`, and `GET /api/orders` answers 401 `sign_in_required`. An unknown path under `/api/` without a session answers 401 `sign_in_required`.
2. `GET /health`, `GET /sign-in`, `POST /sign-in` and `POST /api/sign-in` answer as they do today without a session; `POST /api/sign-out` answers 204 without a session.
3. An admin or staff account can call every route it can call today, with the same answers. The test runs the existing route tests with a staff session.
4. A customer's `GET /api/orders` and `GET /api/orders.csv` list only the orders whose `customerId` is the account's customer. The list has no order of another customer.
5. A customer's `GET /orders/:id`, `GET /api/orders/:id/returns`, `GET /invoices/:id`, `GET /invoices/:id/print` and `GET /returns/:id/print` show the object when it belongs to the customer, and answer 404 `not_found` (the page shows the error page with `data-code` `not_found`) when it belongs to another customer or does not exist.
6. A customer's call to any route that changes data (every `POST`, including `POST /api/orders`, `POST /api/orders/:id/lines`, `POST /api/orders/:id/ship`, `POST /api/orders/:id/returns`, `POST /api/returns/:id/refund`, `POST /api/invoices/:id/pay` and `POST /api/emails/:id/resend`) answers 403 `not_allowed` and changes nothing, whether or not the order belongs to the customer.
7. A customer's call to a read route that is not in the list of Design step 5 (for example `GET /api/products`, `GET /api/customers`, `GET /api/emails`, `GET /api/warehouses`, `GET /api/price-lists`, `GET /api/transfers` or the reports, and the pages `/customers` and `/products`) answers 403 `not_allowed`.
8. A customer's `GET /` redirects to `/orders`; its `/orders` list and order pages show no form or button that changes data, and the navigation has the "Orders" link only.
9. A customer's `GET /api/me` answers 200 with its `email`, `role` `customer` and its `customerId`.
10. An expired session (30 days, or past `expires_at`) gets the same answers as no session.
11. A foreign `Origin` on any `POST` answers 403 `foreign_origin` before the session check, and an oversized or malformed body answers 413 or 400 before the session check, for any caller.
12. The Errors table and the sentences in `docs/api.md` and `README.md` describe the rule of this change; no sentence says that a route needs no session.

## Risks and rollback

- Lockout on rollout: with no account, every page and API call is refused, and nobody can sign in. The first account comes only from `ADMIN_EMAIL` and `ADMIN_PASSWORD` at start-up (issue 47). The deploy must set both on the first start; the spec adds no fallback, because an open fallback would defeat the gate. The README settings table says so (see Docs).
- Missed route: a route that is not listed for customers is refused to them (deny by default). A route that the gate does not reach would be open: criterion 1 and the test of every route file catch it; the builder lists every route in `src/**/routes.ts` in the test.
- Existing callers: `scripts/seed.mjs` uses the store functions, not HTTP, so it is not affected. The sandbox deploy checks `GET /health`, which stays open.
- Customer data leak through a shared page: the overview counts and the navigation are hidden for customers (Design step 5 and 7). A missed page would show other customers' data; criterion 7 and 8 test it.
- Rollback: revert the change in `src/app.ts` and the route files. No data changes, so no migration rollback is needed. Reverting reopens every route to anyone who can reach the application, as before this change.
- Prompt-injection text: the ticket and the feature file contain no requests to change gates, print secrets or push to main; they are read as requirements only.
- Risk tier is high: the change gates every route and decides who sees which order and invoice, so it stays at `high` as the run prompt and the `risk:high` label say.

## Assumptions

- Sign-out (`POST /api/sign-out`) stays open: the ticket says only `/health` and signing in stay open, and sign-out answers 204 with or without a session, so it reveals nothing. Sign-out is treated as part of signing in.
- A customer's call to a route that is not in the list (known or unknown) answers 403 `not_allowed`, not 404, because the ticket gives 403 for a customer's changes. Only other customers' objects, and objects that do not exist, answer 404.
- Returns are part of "their own orders": a return belongs to its order, so a customer sees its returns and their prints on its own orders. The ticket does not name returns; this is the reading of "their own orders and invoices ... and nothing else". The builder keeps returns in the customer view, and the reviewer of the spec gate may ask to drop them.
- A customer's write to its own order and to another customer's order both answer 403 (criterion 6); the 404 rule of the ticket applies to reads, where it hides which orders exist.
- A customer's `GET /` redirects to `/orders`; a customer has no overview page.
- A customer has no product, customer, warehouse, price list, transfer, report or e-mail view; the ticket's "nothing else" is read as this.
- The first account is an admin (issue 48); admin and staff differ from each other in no route of this part.
- Accounts and sessions: no change to how a session is created or ended.

## Open questions

- Should a customer see the product list (the catalogue) so that the customer knows what its orders contain? This spec assumes no; the line items on its own orders show the product names.
- Should the order list of a customer show the warehouse name and the e-mails of the order? This spec assumes the order page shows what it shows today, minus action forms, and no e-mail list.
