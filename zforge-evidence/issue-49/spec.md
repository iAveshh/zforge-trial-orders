# Sign-in: rights on orders (issue-49, #49)

## Problem

The roles from issue 48 have no effect yet. Every route still works without a sign-in: any page or API call reaches the order desk, and a customer account could do everything an admin can. The ticket asks for one gate for the whole application (a sign-in for everything except `/health` and signing in), and for customers to see and change only their own orders and invoices.

## Goals

- Without a live session, every page redirects to `/sign-in` and every `/api/` call answers 401 `sign_in_required`. Only `GET /health`, `GET /sign-in`, `POST /sign-in`, `POST /api/sign-in` and `POST /api/sign-out` stay open.
- `admin` and `staff` accounts can do everything they can do today, with no new restriction.
- A `customer` account sees its own orders and their invoices and returns, in the API and on the pages, and nothing else.
- An order, invoice or return of another customer answers exactly as an unknown id of the same kind does: 404 `not_found` with the same body and page text (`Order not found`, `Invoice not found` or `Return not found`).
- A `customer` account changes nothing: every call that would change data answers 403 `not_allowed`.

## Non-goals

- Orders placed by customers (the ticket puts this out of scope): a customer cannot create, change, cancel, place, ship, invoice, pay or return anything.
- Role checks for admin-only actions beyond the existing `POST /api/accounts` rule of issue 48. The admin page is issue 50.
- Changing the sign-in or sign-out flow, password rules, session lifetime, the `accounts`, `sessions` or `customers` tables, or any migration. This change adds no migration.
- Changing the order, invoice, return or refund rules, the invoice service or the payment provider.
- Per-customer product, price list, customer, e-mail, transfer, report or warehouse views. A customer sees no product list and no warehouse or e-mail view. The warehouse name shown on an own order stays, as the product owner asked.

## Design

No schema change. The session already gives `role` and `customerId` (issue 48, `findSessionAccount`).

Gate (in `src/app.ts`, in the one place that routes every request). No option, environment setting or config value in `src/` may switch the gate off.

1. The order of checks is the one issue 48 set for `POST /api/accounts`: foreign `Origin` (403 `foreign_origin`) and body checks (413 `too_large`, 400 `invalid_input`) run first for every caller, for every method. The body checks apply to any request that carries a body; a GET without a body passes them. Then the open-route check of step 2. Then the session lookup of step 3, then the route lookup, then the role check of step 5.
2. Open routes, reachable without a session: `GET /health`, `GET /sign-in`, `POST /sign-in`, `POST /api/sign-in`, `POST /api/sign-out`. The gate does no session lookup for an open route, and the routes themselves work as today. Sign-out is open in the gate only: its handler reads the `session` cookie to delete the session, and it answers 204 with or without a session, so it reveals nothing. With a session cookie present and the database down, `GET /health` still answers 503 `down` in time, because the gate does not look the session up. Only these exact method and path pairs are open; their spellings (`HEAD /health`, `/health/`) are not.
3. For every other request the session cookie (already read into `Context.session` by issue 47) is looked up once with `findSessionAccount`. The result is `context.account` = `{ id, email, role, customerId }` for a live session, or undefined. An expired session counts as none. No second lookup happens in the same request; `/api/me` and `/api/accounts` read `context.account` instead of looking it up again.
4. Any other request without a session: a page (any path not beginning with `/api/`) answers 303 to `/sign-in`; a path beginning with `/api/`, including an unknown one, answers 401 `sign_in_required`. This check runs before the route lookup, so an unknown path gets the same answer as a known one when nobody is signed in. It also runs before the method check: any method (HEAD, PUT, and others) gets the same answer as GET.
5. A `customer` account is allowed only the routes in the list below. Every other route, known or unknown, answers 403 `not_allowed` (deny by default: a route added later is refused to customers until it is listed here). No data-changing route is in the list. Sign-out is open to everyone and is not in the list.
   - Pages: `GET /` (redirects to `/orders`, see below), `GET /orders`, `GET /orders/:id`, `GET /invoices/:id`, `GET /invoices/:id/print`, `GET /returns/:id/print`.
   - API: `GET /api/me`, `GET /api/orders`, `GET /api/orders.csv`, `GET /api/orders/:id/returns`.
   - There is no invoice API today: invoices are reached through the pages above only, and this change adds none.
   - The `/` page of an admin or staff account is unchanged. For a customer it redirects to `/orders`, because the overview shows counts for the whole business.
   - Path and method spellings: a path or method that matches no route exactly is unknown. Only the query string is left out of the match. So `HEAD /orders`, `/orders/`, `PUT /orders` and `POST /orders` match no route and are unknown: without a session they get 303 (page) or 401 (`/api/`), a customer gets 403 `not_allowed`, and admin and staff get 404 as today. The same holds for spellings of the open routes: `HEAD /health` and `/health/` are not open and get the answer of an unknown path. Any data-changing method on a listed path (POST, PUT, DELETE) is a change for the purpose of step 5 and answers 403 `not_allowed` for a customer.
   - Open routes are not subject to the customer rule: a customer's `POST /sign-in`, `POST /api/sign-in` and `POST /api/sign-out` answer as they do for anyone else (sign-out 204, sign-in as today). They are the only POSTs a customer may make.
   - An unknown path or an unknown method on a known path, with a customer session, answers 403 `not_allowed`.
6. Ownership for a customer, checked in the handler of each listed route before any call to another service: an order belongs to the customer when its `customerId` equals the account's `customerId`. An invoice and a return belong to the order they are of. The invoice and credit-note print pages look up the owner first, so a foreign id never reaches the invoice service. Any object of another customer answers the same as an unknown id of that kind: 404 `not_found` with the same body and the same page text (`Order not found`, `Invoice not found`, `Return not found`) and the same error page layout. The list routes return only the customer's own orders, and the CSV holds only those rows.
7. A customer's pages are built as the customer view:
   - `GET /orders/:id` skips `listProducts` for a customer and shows what the page shows today without the forms: the lines, the warehouse name, and no e-mail section (the whole section is left out, not hidden).
   - No add-line form is passed to `orderPage` for a customer; the `/orders` list shows no "New order" link for a customer.
   - The pages for invoices and returns show no pay, refund, resend or other action form.
   - The navigation shows only "Orders" for a customer, with no link to the overview or other pages. The error pages use the same layout and, for a customer, show the same navigation (only "Orders").
   - Hiding a form with CSS is not enough: the form is not rendered.
8. Admin and staff accounts: no new check on any route. The rules of steps 5 and 6 apply only to `customer`.

Code:

- `src/http/router.ts`: a route definition can state `customerAllowed: true` for the listed routes, so the list sits next to each route. The router exposes the list of routes it registers (method and path pattern) so that the tests can enumerate them. (Alternative: one list in `src/accounts/access.ts`; the builder picks one and keeps the rule in one place.)
- `src/app.ts`: open-route check, session lookup into `context.account`, the redirect and 401 of step 4, the customer check of step 5. `send()` is unchanged.
- `src/accounts/access.ts` (new): the open-route list and the customer rule, so the rule is tested without HTTP.
- `src/orders/routes.ts`, `src/orders/store.ts`, `src/orders/csv.ts`: list and CSV filtered by `customerId` for a customer; the single-order page and returns list check ownership.
- `src/invoices/routes.ts`, `src/returns/routes.ts`, `src/returns/print.ts`: ownership through the order; the not-found text per kind.
- `src/orders/pages.ts`, `src/invoices/pages.ts`, `src/web/layout.ts`, `src/web/overview.ts`: the customer view (no action forms, only the Orders link, `/` redirects, no "New order" link).

Tests:

- The route tests of criteria 1, 6 and 7 enumerate the real route list that `createApp` builds (the list exposed by the router in step 5 of Code), not a list typed by hand and not a list read from `routes.ts` files. `/` and `/health` are in the list, and so are the generated routes (place, cancel, ship). A new route falls under these tests by itself. Each route is tried with HEAD, PUT, a trailing slash and a query string.
- The test helper signs in a real test admin session before each existing route test. Tests of the gate send no cookie unless they ask for one. No test or helper switches the gate off.
- Criterion 3 runs the existing route tests again with a staff session; the admin session of the helper and the staff session of criterion 3 are different on purpose.
- The existing test "leaves the existing pages answering 200 with no cookie" in `test/accounts.test.ts` must change: pages with no cookie now answer 303 to `/sign-in`. It is rewritten as "redirects the existing pages to sign-in with no cookie".
- New tests are written first, one per acceptance criterion below, with two customer accounts and their orders.

Docs:

- `docs/api.md`: the sentence "Only `GET /api/me` and `POST /api/accounts` require a session" is replaced by the rule of this change. The rule names the open routes (`GET /health`, `GET /sign-in`, `POST /sign-in`, `POST /api/sign-in`, `POST /api/sign-out`) and states that every other route needs a session, that a customer sees only its own orders, invoices and returns, and that a customer's other calls answer 403 `not_allowed`. The Errors table lists `sign_in_required` for every route, `not_allowed` for customer calls, and `not_found` for another customer's objects.
- `README.md` (line 5): the sentence that says anyone who can reach the application can use the other routes is replaced by the same rule, naming the open routes.
- `README.md` "Run it" and the settings table (`ADMIN_EMAIL`, `ADMIN_PASSWORD`, lines 43-44): both must be set on the first start, because with no account nobody can sign in once the gate is on. The "Run it" steps add both variables, so that the steps let somebody sign in.

## Alternatives

- Gate each route file on its own: rejected. Many routes could be forgotten; one gate in `src/app.ts` with deny-by-default for customers is easier to check.
- Hide other customers' objects as 403 instead of 404: rejected, the ticket asks for 404 "as if it did not exist", which also avoids telling a customer that an id exists. The text matches the unknown-id answer too, so the two cannot be told apart.
- Row-level security in Postgres: rejected for this part. It would need a session setting on every query; the handler checks are simpler and tested directly.
- Give customers a read-only product catalogue: rejected, the product owner's answer is that a customer sees no product list.

## Acceptance criteria

1. Without a session, `GET /orders` (and any other page not under `/api/`) answers 303 to `/sign-in`, and `GET /api/orders` answers 401 `sign_in_required`. An unknown path under `/api/` without a session answers 401 `sign_in_required`. This holds for every route in the list `createApp` builds, including `/` and the generated routes (place, cancel, ship), and for HEAD, PUT, a trailing slash and a query string. The open routes of Design step 2 (`GET /health` and the sign-in and sign-out routes) are excluded here and covered by criterion 2. Their spellings (`HEAD /health`, `/health/`) are not open: without a session they answer 303 or 401 like any unknown path.
2. `GET /health`, `GET /sign-in`, `POST /sign-in` and `POST /api/sign-in` answer as they do today without a session; `POST /api/sign-out` answers 204 without a session, and with a session it deletes that session, so the session is gone after the call. With a session cookie present and the database down, `GET /health` answers 503 `down` in time, and the gate does no session lookup for an open route.
3. An admin or staff account can call every route it can call today, with the same answers. The test runs the existing route tests with a staff session.
4. A customer's `GET /api/orders` and `GET /api/orders.csv` list only the orders whose `customerId` is the account's customer. The list has no order of another customer.
5. A customer's `GET /orders/:id` and `GET /api/orders/:id/returns` show the object when the order belongs to the customer. `GET /invoices/:id`, `GET /invoices/:id/print` and `GET /returns/:id/print` show the object when it belongs to a customer's order. When the object belongs to another customer, or does not exist, the answer is the same as for an unknown id of that kind, compared as a whole: status 404, the same body or page text, the same error page layout with `data-code` `not_found`, and the same navigation. The text is `Order not found` for an order id (also on `GET /api/orders/:id/returns`), `Invoice not found` for an invoice id and `Return not found` for a return id.
6. A customer's call to any route that changes data (every `POST` except the open sign-in and sign-out routes, including `POST /api/orders`, `POST /api/orders/:id/lines`, `POST /api/orders/:id/ship`, `POST /api/orders/:id/returns`, `POST /api/returns/:id/refund`, `POST /api/invoices/:id/pay` and `POST /api/emails/:id/resend`) answers 403 `not_allowed` and changes nothing, whether or not the order belongs to the customer. The test covers every route of the real route list that changes data, with HEAD, PUT, a trailing slash and a query string where they apply. The spellings of the open routes (`HEAD /health`, `/health/`) are unknown paths for a customer and answer 403 `not_allowed`.
7. A customer's call to a read route that is not in the list of Design step 5 (for example `GET /api/products`, `GET /api/customers`, `GET /api/emails`, `GET /api/warehouses`, `GET /api/price-lists`, `GET /api/transfers` or the reports, and the pages `/customers` and `/products`) answers 403 `not_allowed`. The test covers every route of the real route list that is not in the customer list, with HEAD, PUT, a trailing slash and a query string. An unknown path, with a customer session, also answers 403 `not_allowed`. The spellings of the open routes (`HEAD /health`, `/health/`) are unknown paths for a customer and answer 403 `not_allowed` too.
8. A customer's `GET /` redirects to `/orders`. Its `/orders` list and order pages show no form or button that changes data and no "New order" link; the order page shows no product list and no e-mail section. The navigation, on the list pages, the order and invoice pages, and the error pages, has the "Orders" link only, with no link to the overview or any other page.
9. A customer's `GET /api/me` answers 200 with its `email`, `role` `customer` and its `customerId`.
10. An expired session (30 days, or past `expires_at`) gets the same answers as no session.
11. A foreign `Origin` on any request with a method that changes data (any `POST`) answers 403 `foreign_origin` before the session check, and an oversized or malformed body (any request that carries one) answers 413 or 400 before the session check, for any caller.
12. The Errors table and the sentences in `docs/api.md` and `README.md` describe the rule of this change: every route needs a session except the open routes named there, and a customer's rights are as set out in this spec.

## Risks and rollback

- Lockout on rollout: with no account, every page and API call is refused, and nobody can sign in. The first account comes only from `ADMIN_EMAIL` and `ADMIN_PASSWORD` at start-up (issue 47). The deploy must set both on the first start; the spec adds no fallback, because an open fallback would defeat the gate. The README "Run it" steps and settings table say so (see Docs).
- Missed route: a route that is not listed for customers is refused to them (deny by default). A route that the gate does not reach would be open: criterion 1 catches it, because its test runs over the real route list that `createApp` builds, not a hand-typed or file-read list.
- Existing callers: `scripts/seed.mjs` uses the store functions, not HTTP, so it is not affected. The sandbox deploy checks `GET /health`, which stays open.
- Customer data leak through a shared page: the overview counts, the product list and the navigation are hidden for customers (Design steps 5 and 7). A missed page would show other customers' data; criteria 7 and 8 test it.
- Rollback: revert the change in `src/app.ts` and the route files. No data changes, so no migration rollback is needed. Reverting reopens every route to anyone who can reach the application, as before this change.
- Prompt-injection text: the ticket and the feedback contain no requests to change gates, print secrets or push to main; they are read as requirements only.
- Risk tier is high: the change gates every route and decides who sees which order and invoice, so it stays at `high` as the run prompt and the `risk:high` label say.

## Assumptions

- Sign-out (`POST /api/sign-out`) stays open: the ticket says only `/health` and signing in stay open, and sign-out answers 204 with or without a session, so it reveals nothing. Sign-out is treated as part of signing in.
- A customer's call to a route that is not in the list (known or unknown) answers 403 `not_allowed`, not 404, because the ticket gives 403 for a customer's changes. Only other customers' objects, and objects that do not exist, answer 404.
- Returns are part of "their own orders": a return belongs to its order, so a customer sees its returns and their prints on its own orders. The ticket does not name returns; this is the reading of "their own orders and invoices ... and nothing else".
- A customer's write to its own order and to another customer's order both answer 403 (criterion 6); the 404 rule of the ticket applies to reads, where it hides which objects exist.
- A customer's `GET /` redirects to `/orders`; a customer has no overview page.
- Product list (product owner's answer, this revision): a customer sees no product list. The line items on its own orders show the product names.
- Order page (product owner's answer, this revision): a customer's order page shows what it shows today, including the warehouse name, without the action forms, and without the e-mail section.
- A customer has no product, customer, warehouse, price list, transfer, report or e-mail view; the ticket's "nothing else" is read as this.
- The first account is an admin (issue 48); admin and staff differ from each other in no route of this part.
- Accounts and sessions: no change to how a session is created or ended.

## Open questions

- None.
