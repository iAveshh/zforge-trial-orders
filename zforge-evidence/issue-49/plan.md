# Plan: sign-in gate and customer rights on orders (issue-49)

Spec: `zforge-evidence/issue-49/spec.md` (the approved revision, spec-ready 2026-12-25T01:36:53Z). Tier: high.
This is a revision of the plan (feedback of iAveshh, 2026-12-25T01:47:07Z, read as requirements). Changes against the previous plan are marked **(revised)**.
Every acceptance criterion (1 to 12) maps to a task below. Tests run with `bash scripts/test.sh` (type check, Vitest suite, invoice service tests); the build with `npm run build`. Each task leaves the tree green where it is committed: the test is written first and seen failing, then the code makes it pass.

Decisions taken here (the spec leaves them open):
- Route list: a route carries `customerAllowed: true` next to its definition. `src/app.ts` exports `buildRoutes()`, which `createApp` uses; the tests enumerate that same list.
- Viewer for the layout: the request's account is kept in an `AsyncLocalStorage` created in `src/accounts/access.ts` (exported `viewerStore`) and set by `src/app.ts` for each request. `layout()` reads it, so the navigation and the error pages follow the customer view without changing the call sites of every page. With no request (no viewer), the full navigation is shown.
- Staff run (criterion 3) **(revised)**: Vitest gets two projects in `vitest.config.ts`. The `admin` project is the default run. The `staff` project runs the existing route tests again with a staff session. The only switch is a test-only environment value, `ZFORGE_TEST_ROLE=staff`, read by `test/helpers/app.ts` and by nothing under `src/`. It chooses which role the helper signs in; it never turns the gate off. Tests that assert an admin-only answer (the admin-only rule of `POST /api/accounts` from issue 48, and the `role` of `GET /api/me`) are written with the helper's `adminOnly` wrapper, which skips them in the `staff` project. No other test is skipped in the staff project.
- Commits **(revised)**: Tasks 1, 2, 3 and 9 are one commit, made only when `bash scripts/test.sh` is green. The other tasks have no commit of their own: the rest of the change is committed once at the end (Task 11), when the full run is green.

## Task 1: test helper, admin session by default, no session on request

Files: `test/helpers/app.ts`, `test/helpers/database.ts` (read only).
- `startApp(options)` uses `db.pool` (never `options.pool`: `test/health.test.ts` passes a fake pool to `createApp`, and the helper's own database must be used for the rows it creates). The pool passed to `createApp` is `db.pool` unless the caller passes its own `pool` option explicitly.
- Default: the helper creates an admin account (`createAccount`, `hashPassword`) and a session (`createSession`) and sends `cookie: session=<token>` on `get`, `post` and `form`. `ZFORGE_TEST_ROLE=staff` (test-only, read only here) makes it create a staff account instead; any other value means admin.
- Option `session: false`: creates no account and no session, and sends no cookie. The tests that count account and session rows ("sign-in routes" and "account creation over HTTP" in `test/accounts.test.ts`) use it.
- `get` sends `redirect: 'manual'` and returns `location` in its result (a 303 must not look like a 200). Its result type is `{ status, type, text, json, location }`.
- Tests with their own `fetch` that need a session (`orders-csv` and `returns-web` test files, which send no `Origin`) send the cookie `session=<token>` explicitly from `TestApp.session`.
- `adminOnly(name, fn)`: wraps `it`; skipped when `ZFORGE_TEST_ROLE=staff`.
- The helper exports the admin token as `TestApp.session` (the staff token in the staff run).
- Test first: the helper's default session is checked by the first test of `test/access-gate.test.ts` (Task 2) once Task 3 is in place.
- Run: `bash scripts/test.sh`. Expected: the existing suite passes (the helper's gate-free behaviour is unchanged until Task 3).

## Task 2: gate tests (criteria 1, 2, 10, 11), written first and seen red

Files: `test/access-gate.test.ts` (new).
- The expected answers are typed in the test, not read from the code:
  - the five open routes of the spec, typed as `GET /health`, `GET /sign-in`, `POST /sign-in`, `POST /api/sign-in`, `POST /api/sign-out`;
  - the ten customer routes of the spec, typed as `GET /`, `GET /orders`, `GET /orders/:id`, `GET /invoices/:id`, `GET /invoices/:id/print`, `GET /returns/:id/print`, `GET /api/me`, `GET /api/orders`, `GET /api/orders.csv`, `GET /api/orders/:id/returns`.
  - A check (in Task 3's gate test, see there) that `OPEN_ROUTES` and the routes of `buildRoutes()` with `customerAllowed: true` equal these typed lists exactly. A route opened by mistake then fails the test.
- Imports `createApp` and `buildRoutes` from `src/app.ts`, and `OPEN_ROUTES` from `src/accounts/access.ts` (both are created in Task 3; until then the import is missing and the file fails, which is the red step).
- Criterion 1: for every route of `buildRoutes()` without a session: page paths (not `/api/`) answer 303 to `/sign-in`; `/api/` paths answer 401 `sign_in_required`. Each route is tried with its method, HEAD, PUT, a trailing slash and a query string. Excluded: the open routes (criterion 2). The spellings `HEAD /health` and `/health/` are tested as unknown paths (303 or 401).
- Unknown path `/api/nope` without a session: 401 `sign_in_required`. `/nope` without a session: 303.
- Criterion 2: `GET /health` (no cookie) answers 200 or 503 as today; `GET /sign-in` 200; `POST /sign-in` (form) 303 or 401 as today; `POST /api/sign-in` as today; `POST /api/sign-out` 204 with no session; with the session cookie of a live session, `POST /api/sign-out` 204 and the session is gone after it.
- Criterion 2, database down: start the app, make `db.pool.query` fail (`vi.spyOn(db.pool, 'query')` rejects), send `GET /health` with a session cookie: answers 503 `down` within 5 s (the 2 s check timeout of `/health` plus a margin), and the spy shows no `FROM sessions` lookup.
- Criterion 10: a session with `expires_at` in the past answers like no session (303 for a page, 401 for `/api/orders`).
- Criterion 11: `POST /api/orders` with `Origin: http://evil.example` and a session answers 403 `foreign_origin`, with no row created. An oversized body (110 kB) with no session on `POST /api/orders` answers 413 `too_large`; a malformed JSON body answers 400 `invalid_input`; both before the session check, for a caller without a cookie and with one. A GET carrying no body passes the body checks.
- Run: `bash scripts/test.sh`. Expected: these tests FAIL (no gate yet). Record the red run in the task notes.

## Task 3: the route list and the gate in `src/app.ts`

Files: `src/app.ts`, `src/http/router.ts`, `src/accounts/access.ts` (new), `src/accounts/routes.ts`, `vitest.config.ts`, `test/helpers/app.ts` (the staff project).
- `src/http/router.ts`: `Route` gets `customerAllowed?: boolean`. `findRoute` unchanged. Add `routePatterns(routes)` returning `{ method, path, customerAllowed }[]` (for the tests).
- `src/accounts/access.ts` (new): `OPEN_ROUTES` = the five exact pairs (`GET /health`, `GET /sign-in`, `POST /sign-in`, `POST /api/sign-in`, `POST /api/sign-out`), `isOpen(method, path)` (exact match, query already removed), the `ViewerAccount` type = `{ id, email, role, customerId }`, and `viewerStore = new AsyncLocalStorage<ViewerAccount | undefined>()`.
- `src/app.ts`:
  - `export function buildRoutes(): Route[]` returns the list currently in `createApp` (same order). `createApp` uses it.
  - Per request, in this order:
    1. `POST`: foreign `Origin` check (403 `foreign_origin`), as today.
    2. Body: read with `readFields` when the request carries a body (a `content-length` above 0 or a `transfer-encoding` header), for any method; `api ? 'json' : 'form'` as today. A body-less request gets `{}`.
    3. Open route (`isOpen`): no session lookup; `context.account` undefined.
    4. Else: `readSessionCookie` then one `findSessionAccount`; keep `{ id, email, role, customerId }` only (no `passwordHash`) as `context.account`.
    5. No account (not open): a page (path not under `/api/`) answers `{ redirect: '/sign-in' }` (303); `/api/` answers 401 `sign_in_required` 'Sign in first'. This check runs before the route lookup and before the method check, so an unknown path gets the same answer as a known one, and any method gets the answer of GET.
    6. Route lookup (`findRoute`). No route: admin and staff get `notFound()` as today; a customer gets 403 `not_allowed`.
    7. Customer with a route that has no `customerAllowed: true`: 403 `not_allowed` 'Not allowed for a customer account'.
  - `GET /api/me` (in `src/accounts/routes.ts`) is marked `customerAllowed: true` here, in Task 3 (revised: two existing tests read it as a customer, so the flag must be set with the gate). `GET /api/me` reads `context.account` instead of a second lookup.
  - `failure()` gets the viewer, so the error page of a customer shows only "Orders" (via the layout viewer, see Task 6).
  - `send()` unchanged.
  - The request's viewer runs inside `viewerStore.run(account, ...)` for the whole handler and for `failure()`.
- Gate tests of Task 2 are added here: `OPEN_ROUTES` equals the typed list of the five open routes; the routes of `buildRoutes()` with `customerAllowed: true` equal the typed list of the ten customer routes. These checks are in `test/access-gate.test.ts`.
- `vitest.config.ts` (revised): two projects, each with its role set explicitly so that no value exported in a shell or in CI can change the admin run: `admin` runs all `test/**/*.test.ts` with `ZFORGE_TEST_ROLE=admin`; `staff` runs the staff file list below and `test/staff-session.test.ts` with `ZFORGE_TEST_ROLE=staff`. The `globalSetup`, `testTimeout` and `hookTimeout` of the current config stay the same in both projects.
  - Staff file list (the 30 files of `test/` that call `startApp(`, from a Grep of the current tree, minus the helper): `product-stock`, `products-search`, `returns-api`, `returns-print`, `returns-refund`, `returns-report`, `returns-rows`, `returns-web-refund-refusals`, `returns-web`, `stock-report`, `transfers`, `warehouse-fixtures`, `warehouses-page`, `warehouses`, `invoice-service-down`, `invoices`, `low-stock`, `me`, `order-emails`, `order-page-warehouse`, `order-warehouse`, `orders-csv`, `orders`, `price-list-pages`, `price-lists`, `accounts`, `catalogue`, `customer-page`, `emails`, `health` (all `.test.ts` under `test/`). Test files that are new in this plan (`access-*`, `staff-session`) are in both projects by their own content, not by this list.
  - Any staff-run failure that is not one of the two `adminOnly` cases stops the build and sends the work back to the plan. No test is skipped silently and the gate is not changed to pass a test.
- Run: `bash scripts/test.sh`. Expected: all Task 2 tests pass; the admin project passes; the existing test `leaves the existing pages answering 200 with no cookie` is changed in Task 9, in this same commit.
- Commit (Tasks 1, 2, 3 and 9 together): `feat: sign-in gate in the app for every route`.

## Task 4: customer list and deny-by-default tests (criteria 6, 7)

Files: `test/access-customer.test.ts` (new).
- Two customers (`customers` rows) and one order each, plus accounts `cust-a@example.com` and `cust-b@example.com` (role customer). Sessions created with `createSession`.
- Criterion 6: for every route of `buildRoutes()` that changes data (every POST except the open sign-in and sign-out), with HEAD, PUT, a trailing slash and a query string, a customer session gets 403 `not_allowed` and the row counts of `orders`, `order_lines`, `invoices`, `returns`, `payments`, `emails` and `accounts` are unchanged. The named routes are included: `POST /api/orders`, `/api/orders/:id/lines`, `/ship`, `/api/orders/:id/returns`, `/api/returns/:id/refund`, `/api/invoices/:id/pay`, `/api/emails/:id/resend`, each on its own order and on the other customer's order.
- Criterion 7: for every route of `buildRoutes()` not marked `customerAllowed` (read routes such as `GET /api/products`, `/api/customers`, `/api/emails`, `/api/warehouses`, `/api/price-lists`, `/api/transfers`, the reports, `/customers`, `/products`), with the same spelling variants: 403 `not_allowed`. Unknown path `/api/nope` and `/nope` with a customer session: 403. `HEAD /health` and `/health/`: 403.
- Run: `bash scripts/test.sh`.
- No commit of its own (see Commits above).

## Task 5: customer rights on the read routes and ownership (criteria 4, 5, 9)

Files: `src/orders/store.ts`, `src/orders/routes.ts`, `src/orders/csv.ts`, `src/invoices/routes.ts`, `src/returns/routes.ts`, `src/accounts/access.ts`, `src/web/overview.ts`.
- Write first in `test/access-customer.test.ts` (new cases) and `test/access-ownership.test.ts` (new):
  - Criterion 4: `GET /api/orders` and `GET /api/orders.csv` of customer A list only A's orders (the CSV lines too). B's order id is absent from both bodies.
  - Criterion 5: A's `GET /orders/:id` and `GET /api/orders/:id/returns` show the object (200). `GET /invoices/:id`, `GET /invoices/:id/print` and `GET /returns/:id/print` of A's order show the object (200). For B's objects and for an unknown id of each kind: the same status 404, the same body (JSON `{error:{code:'not_found',message}}`) or page text, `data-code="not_found"`, the same layout and navigation. Messages: `Order not found` (also for `/api/orders/:id/returns`), `Invoice not found`, `Return not found`. The test compares the whole response text with the unknown-id response text, after replacing the id.
  - Criterion 9: `GET /api/me` as customer A answers 200 `{email, role:'customer', customerId}`.
  - Criterion 8 (partial): `GET /` as a customer answers 303 to `/orders`.
- Implement:
  - `src/accounts/access.ts`: `assertOrderOf(pool, account, orderId)`: for a non-customer, returns; for a customer, selects `customer_id` from `orders`; a missing row or a different `customer_id` throws `new AppError(404,'not_found','Order not found')`. Same for `assertInvoiceOf` (join `invoices` to `orders`, message `Invoice not found`) and `assertReturnOf` (join `returns` to `orders`, message `Return not found`). The message strings are copied from the stores' own not-found errors (check `getInvoice`, `getOrder` and the returns print lookup), so an unknown id answers the same text.
  - `src/orders/store.ts`: `listOrders(pool, customerId?)` and `listOrderExport(pool, customerId?)` add `WHERE customer_id = $1` when given. Admin and staff call without it.
  - `src/orders/routes.ts`: `GET /api/orders`, `/api/orders.csv`, `/orders` pass `context.account?.role === 'customer' ? account.customerId : undefined`; `GET /orders/:id` and `GET /api/orders/:id/returns` call `assertOrderOf` first. Mark `customerAllowed: true` on `GET /api/orders`, `GET /api/orders.csv`, `GET /orders`, `GET /orders/:id`, `GET /api/orders/:id/returns`.
  - `src/invoices/routes.ts`: `GET /invoices/:id` and `GET /invoices/:id/print` call `assertInvoiceOf` first, then the existing code (the invoice service is not called for a foreign id). `customerAllowed: true` on both.
  - `src/returns/routes.ts`: `GET /returns/:id/print` calls `assertReturnOf` first. `customerAllowed: true`.
  - `src/web/overview.ts`: `GET /` is `customerAllowed: true`; a customer gets `{ redirect: '/orders' }`.
  - `src/accounts/routes.ts`: `POST /api/accounts` passes `context.account` to `createAccountAs` (no second lookup; admin-only rule of issue 48 unchanged).
- Queries are parameterised; no string concatenation of ids.
- Run: `bash scripts/test.sh`. Expected: these pass.
- No commit of its own.

## Task 6: customer view of the pages (criteria 5 layout, 8)

Files: `src/web/layout.ts`, `src/app.ts` (viewer context), `src/orders/pages.ts`, `src/orders/routes.ts`, `src/invoices/pages.ts`, `src/invoices/routes.ts`.
- Write first in `test/access-pages.test.ts` (new). Orders used: a draft, a placed, a shipped order (with an unpaid return), and an open invoice, all of customer A. The checks are on the whole page, not a fragment (revised):
  - `GET /orders` as A: no "New order" link, no `method="post"`.
  - `GET /orders/:id` as A, for the draft, placed, shipped (with unpaid return) and open-invoice orders: no `method="post"`; no "Pay back" and no "Record a return" text; no add-line form; no action form (place, cancel, ship, invoice, return); no product list (no `/products` option text); no e-mail section (the section element is absent, not hidden); the warehouse name is still shown.
  - `GET /invoices/:id` as A (open invoice): no `method="post"`, no pay form, no "Pay" button.
  - `GET /returns/:id/print` as A: no form.
  - The navigation of the list, order, invoice pages and of an error page (e.g. `GET /orders/<B's id>`): the `Orders` link only, no link to `/` (Overview), `/products`, `/customers` or the other pages. The error page's own "Go to the overview" link (outside the nav) is also absent for a customer (revised).
  - Admin still sees the full navigation and forms: one check that admin's `/orders` has the "New order" link and the error page has "Go to the overview".
- Implement:
  - `src/web/layout.ts`: `layout()` reads the viewer from `viewerStore`. For a customer, the `<nav>` has only `<a href="/orders">Orders</a>`. No viewer or a non-customer: the full nav as today. `errorPage` uses `layout`, and its "Go to the overview" link is left out for a customer (revised).
  - `src/app.ts`: `viewerStore.run(context.account, ...)` around the handler and around `failure()`.
  - `src/orders/pages.ts`: `ordersPage` shows no "New order" link for a customer. `orderPage` takes the customer view: no add-line form, no action forms (place, cancel, ship, invoice, return), and no "Pay back" or "Record a return" controls (revised), no e-mail section (whole section omitted); the warehouse name stays.
  - `src/orders/routes.ts`: `GET /orders/:id` skips `listProducts` and `listEmailsOfOrder` for a customer and passes `undefined` for them.
  - `src/invoices/pages.ts`: `invoicePage` shows no pay form for a customer.
  - Hiding by CSS is not used: the forms and controls are not rendered.
- Run: `bash scripts/test.sh`.
- No commit of its own.

## Task 7: staff sessions answer the existing routes as admin (criterion 3) (revised)

Files: `test/staff-session.test.ts` (new), `vitest.config.ts` (the `staff` project of Task 3).
- The run is the existing route test files under the `staff` project (`ZFORGE_TEST_ROLE=staff`), so every existing route test runs with a staff session.
- Tests whose expectation is admin-only are wrapped in `adminOnly` and skipped in the staff run. These are: the admin-only rule of `POST /api/accounts` (issue 48: staff get 403 `not_allowed`), and the `role` value in the body of `GET /api/me`. Nothing else is skipped.
- `test/staff-session.test.ts` (new) runs in both projects. It creates its own staff account and session with `createAccount` and `createSession` (independent of `ZFORGE_TEST_ROLE`, so the admin run does not test admin twice), and checks: a staff session gets the same status and body as an admin session for every route of `buildRoutes()` (spelling variants included) except the admin-only rule: `POST /api/accounts` as staff answers 403 `not_allowed`, and `GET /api/me` as staff answers `role` `staff`. No 401 `sign_in_required` for a staff session on any route. An unknown path gets 404 as today.
- Fixture order and invoice come from `test/helpers/orders.ts`.
- Expected: PASS once Tasks 3 to 6 are in place. If an answer differs for a reason other than the admin-only rule, fix the gate, not the test.
- No commit of its own.

## Task 8: sign-out and open routes

Covered by Task 2 (criteria 2 and 10). No separate code.

## Task 9: the existing tests the spec changes (criterion 1 on existing pages)

Files: `test/accounts.test.ts`, and any test file that calls `createApp` or raw `fetch` against the app without the helper (list them with a Grep for `createApp(` and `fetch(` in `test/`; `test/accounts.test.ts:643` only reads source text and is unchanged).
- Replace `leaves the existing pages answering 200 with no cookie` (lines 474 to 477) with `redirects the existing pages to sign-in with no cookie`: `GET /` with no cookie answers 303 to `/sign-in`; `GET /api/products` with no cookie answers 401 `sign_in_required`. The requests use the helper with `session: false`.
- The describe blocks "sign-in routes" and "account creation over HTTP" in `test/accounts.test.ts` use `startApp({ session: false })` (revised: they count account and session rows, and the default admin session would change those counts). Their `get` assertions use the `location` field (`redirect: 'manual'`).
- `orders-csv` and `returns-web` test files send the session cookie explicitly (no `Origin`) (revised).
- Done in the same green commit as Task 3.

## Task 10: docs (criterion 12)

Files: `docs/api.md`, `README.md`.
- Test first in `test/accounts.test.ts` (the documentation tests at lines 671 to 682): add `it('names the open routes in both files')`: `README.md` and `docs/api.md` contain `GET /health`, `GET /sign-in`, `POST /sign-in`, `POST /api/sign-in`, `POST /api/sign-out`, and the phrase "every other route needs a session" (case-insensitive). Expected FAIL first.
- `docs/api.md`: replace the sentence "Only `GET /api/me` and `POST /api/accounts` require a session" with the rule of the spec (open routes; every other route needs a session; a customer sees only its own orders, invoices and returns; a customer's other calls answer 403 `not_allowed`). Errors table: `sign_in_required` for every route; `not_allowed` for customer calls; `not_found` for another customer's objects. Keep the mentions of `GET /api/me` and `POST /api/accounts` (the existing test at line 677 requires them in both files).
- `README.md` line 5: replace the sentence about anyone who can reach the application with the same rule and the open-route list.
- `README.md` "Run it" steps and the settings table (lines 43 and 44): `ADMIN_EMAIL` and `ADMIN_PASSWORD` must be set on the first start; the steps add both.
- Run: `bash scripts/test.sh`.
- No commit of its own.

## Task 11: build, final check, one commit

- Run `npm run build`. Expected: passes.
- Run `bash scripts/test.sh` once more. Expected: passes, both Vitest projects (`admin` and `staff`) and the invoice service tests.
- Confirm that only these changed: `src/`, `test/`, `docs/`, `README.md`, and `vitest.config.ts` (revised: allowed for the staff project). No `zforge.yaml`, `.claude/**`, `.zforge/**`, `.github/**`.
- Commit the rest of the change once, after the green run: `feat: customer rights on orders, customer view and docs`.

## Risks and checks for the build

- Lockout: the test helper creates the admin session; the README steps set `ADMIN_EMAIL`/`ADMIN_PASSWORD`.
- A route added later is refused to customers by default (no `customerAllowed` flag): Task 4 covers it.
- A wrongly opened route fails the typed-list check of Task 2/3.
- The `ZFORGE_TEST_ROLE` value is read only by `test/helpers/app.ts`; `src/` never reads it. Staff runs skip only `adminOnly` tests.
- The DB-down test (Task 2) must not depend on timing beyond the 2 s check timeout of `/health`.
- Queries in Task 5 must be parameterised; no string concatenation of ids.
- Do not log the session token, the email of a customer or the password.
