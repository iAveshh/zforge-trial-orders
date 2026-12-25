# Plan: sign-in gate and customer rights on orders (issue-49)

Spec: `zforge-evidence/issue-49/spec.md` (the approved revision, spec-ready 2026-12-25T01:36:53Z). Tier: high.
Every acceptance criterion (1 to 12) maps to a task below. Tests run with `bash scripts/test.sh`; the build with `npm run build`. Each task leaves the tree green: the test is written first, seen failing, then the code makes it pass.

Decisions taken here (the spec leaves them open):
- Route list: a route carries `customerAllowed: true` next to its definition (the spec's first option). `src/app.ts` exports `buildRoutes()`, which `createApp` uses; the tests enumerate that same list.
- Viewer for the layout: the request's account is kept in an `AsyncLocalStorage` created in `src/accounts/access.ts` (exported `viewerStore`) and set by `src/app.ts` for each request (Task 3 creates it; Task 6 reads it in `layout()`). `layout()` reads it, so the navigation and error pages follow the customer view without changing the call sites of every page. With no request (no viewer), the full navigation is shown.
- Criterion 3 (staff run): a test in `test/staff-session.test.ts` runs the real route list with a staff session and checks each answer equals the admin answer for the same request (not 401 or 403, same status and body). No extra command is needed.

Commit rule for the whole plan: a commit is made only when `bash scripts/test.sh` is green. Red steps (a new test seen failing) happen inside a task before its code, and are not committed on their own. Tasks 1 to 3 are one commit series; tasks 9 and 10 follow.

## Task 1: test helper signs in a real admin session

Files: `test/helpers/app.ts`, `test/helpers/database.ts` (read only).
- `startApp()` creates an admin account (`createAccount`, `hashPassword`) and a session (`createSession`) and sends `cookie: session=<token>` on `get`, `post` and `form` by default. Option `session: false` sends no cookie. Option `role` is not added. The helper exports the admin's token as `TestApp.session`.
- Test first: `test/helpers/app.ts` is exercised by the first test of `test/access-gate.test.ts` (Task 2): "the helper's default session is an admin session" (`GET /api/me` returns role `admin`). Until Task 3 the gate ignores the cookie, so this test is run after Task 3 is in place; Task 1 itself only changes the helper and keeps the existing suite green.
- Run: `bash scripts/test.sh`. Expected: the existing suite passes.
- Commit: `test: sign in an admin session in the test helper`.

## Task 2: gate tests (criteria 1, 2, 10, 11), written first and seen red

Files: `test/access-gate.test.ts` (new). Imports `createApp` and `buildRoutes` (Task 3 exports `buildRoutes` from `src/app.ts`).
Write these first and see them fail before Task 3's code; the commit is made with Task 3 when all are green:
- Criterion 1: for every route of `buildRoutes()` (Task 3 exports it; until then import is missing, so the test file first imports `createApp` and a list from `src/app.ts`), without a session: page paths (not `/api/`) answer 303 to `/sign-in`; `/api/` paths answer 401 `sign_in_required`. Each route tried with its method, HEAD, PUT, a trailing slash and a query string. Excluded: the open routes (criterion 2). Spellings `HEAD /health` and `/health/` are tested as unknown paths (303 or 401).
- Unknown path `/api/nope` without session: 401 `sign_in_required`. `/nope` without session: 303.
- Criterion 2: `GET /health` (no cookie) answers 200 or 503 as today; `GET /sign-in` 200; `POST /sign-in` (form) 303 or 401 as today; `POST /api/sign-in` as today; `POST /api/sign-out` 204 with no session; with a session cookie of a live session, `POST /api/sign-out` 204 and the session is gone after it.
- Criterion 2 DB-down: start the app, make `pool.query` fail (use `vi.spyOn(db.pool, 'query')` to reject), send `GET /health` with a session cookie: answers 503 `down` in time (within the 2 s check timeout of `/health` in `src/app.ts` plus a margin; the test allows 5 s), and the spy shows no `FROM sessions` lookup.
- Criterion 10: a session with `expires_at` in the past answers like no session (303 for a page, 401 for `/api/orders`).
- Criterion 11: `POST /api/orders` with `Origin: http://evil.example` and a session answers 403 `foreign_origin`, with no row created. An oversized body (110 kB) with no session on `POST /api/orders` answers 413 `too_large`; a malformed JSON body answers 400 `invalid_input`; both before the session check, for a caller without a cookie and with one. A GET carrying no body passes the body checks.
- Run: `bash scripts/test.sh`. Expected: these tests FAIL (no gate yet).
- Commit: `test: gate tests for sign-in, open routes, expiry and body checks`.

## Task 3: the route list and the gate in `src/app.ts`

Files: `src/app.ts`, `src/http/router.ts`, `src/accounts/access.ts` (new).
- `src/http/router.ts`: `Route` gets `customerAllowed?: boolean`. `findRoute` unchanged. Add `routePatterns(routes)` returning `{ method, path, customerAllowed }[]` (for the tests).
- `src/accounts/access.ts` (new): `OPEN_ROUTES` = the five exact pairs (`GET /health`, `GET /sign-in`, `POST /sign-in`, `POST /api/sign-in`, `POST /api/sign-out`), `isOpen(method, path)` (exact match, query already removed), and the `ViewerAccount` type = `{ id, email, role, customerId }`, and `viewerStore` = `new AsyncLocalStorage<ViewerAccount | undefined>()`.
- `src/app.ts`:
  - `export function buildRoutes(): Route[]` returns the list currently in `createApp` (same order). `createApp` uses it.
  - Per request, in this order:
    1. `POST`: foreign `Origin` check (403 `foreign_origin`), as today.
    2. Body: read with `readFields` when the request carries a body (a `content-length` above 0 or a `transfer-encoding` header), for any method; `api ? 'json' : 'form'` as today. A body-less request gets `{}`.
    3. Open route (`isOpen`): no session lookup; `context.account` undefined.
    4. Else: `readSessionCookie` then one `findSessionAccount`; keep `{ id, email, role, customerId }` only (no `passwordHash`) as `context.account`.
    5. No account (not open): page (path not under `/api/`) answers `{ redirect: '/sign-in' }` (303); `/api/` answers 401 `sign_in_required` 'Sign in first'. This check runs before the route lookup and before the method check, so an unknown path gets the same answer as a known one.
    6. Route lookup (`findRoute`). No route: admin/staff get `notFound()` as today; a customer gets 403 `not_allowed`.
    7. Customer with a route that has no `customerAllowed: true`: 403 `not_allowed` 'Not allowed for a customer account'.
  - `failure()` gets the viewer so the error page of a customer shows only "Orders" (via the layout viewer, see Task 6).
  - `send()` unchanged.
  - The request's viewer is run inside `AsyncLocalStorage.run(account, ...)` for the whole handler and `failure()`.
- Run: `bash scripts/test.sh`. Expected: all Task 2 tests pass. The existing test `leaves the existing pages answering 200 with no cookie` (`test/accounts.test.ts:474`) is changed in Task 9, which must be in the same green commit: do Task 9's edit in this task's run so the tree is green at commit time.
- Commit (Tasks 1, 2, 3, 9 together): `feat: sign-in gate in the app for every route`.

## Task 4: customer list and deny-by-default tests (criteria 6, 7, 1 for the real list)

Files: `test/access-customer.test.ts` (new).
- Two customers (`customers` rows) and one order each, plus accounts `cust-a@example.com` and `cust-b@example.com` (role customer). Sessions created with `createSession`.
- Criterion 6: for every route of `buildRoutes()` with a data-changing method (every POST except the open sign-in and sign-out), with HEAD, PUT, a trailing slash and a query string, a customer session gets 403 `not_allowed` and the table counts of `orders`, `order_lines`, `invoices`, `returns`, `payments`, `emails`, `accounts` are unchanged. Includes `POST /api/orders`, `/api/orders/:id/lines`, `/ship`, `/api/orders/:id/returns`, `/api/returns/:id/refund`, `/api/invoices/:id/pay`, `/api/emails/:id/resend`, on its own and on the other customer's order.
- Criterion 7: for every route not marked `customerAllowed` (read routes such as `GET /api/products`, `/api/customers`, `/api/emails`, `/api/warehouses`, `/api/price-lists`, `/api/transfers`, the reports, `/customers`, `/products`), with the same spelling variants: 403 `not_allowed`. Unknown path `/api/nope` and `/nope` with a customer session: 403. `HEAD /health` and `/health/`: 403.
- Write first. With Task 3 in place, the 403 rule already holds for routes without the flag, so these tests pass as soon as the flags of Tasks 5 and 6 are set correctly. Red step: before the flags exist, every route is unflagged, so the read-route tests for listed routes (criterion 4 to 5 in Task 5) are the ones that go red. Record that red run in the task notes.
- Run: `bash scripts/test.sh`.
- Commit with Task 5 (not on its own): `feat: customers see their own orders, invoices and returns only`.

## Task 5: customer rights on the read routes and ownership (criteria 4, 5, 9)

Files: `src/orders/store.ts`, `src/orders/routes.ts`, `src/orders/csv.ts`, `src/invoices/routes.ts`, `src/returns/routes.ts`, `src/accounts/access.ts`, `src/accounts/routes.ts`, `src/web/overview.ts`.
- Write first in `test/access-customer.test.ts` (new cases) and `test/access-ownership.test.ts` (new):
  - Criterion 4: `GET /api/orders` and `GET /api/orders.csv` of customer A list only A's orders (the CSV lines too). B's order id is absent from both bodies.
  - Criterion 5: A's `GET /orders/:id`, `GET /api/orders/:id/returns` show the object (200). `GET /invoices/:id`, `GET /invoices/:id/print`, `GET /returns/:id/print` of A's order show the object (200). For B's objects and for an unknown id of each kind: the same status 404, the same body (JSON `{error:{code:'not_found',message}}`) or page text, `data-code="not_found"`, the same layout and navigation. Messages: `Order not found` (also for `/api/orders/:id/returns`), `Invoice not found`, `Return not found`. The test compares the whole response text with the unknown-id response text, after replacing the id.
  - Criterion 9: `GET /api/me` as customer A answers 200 `{email, role:'customer', customerId}`.
  - Criterion 8 (partial): `GET /` as a customer answers 303 to `/orders`.
- Implement:
  - `src/accounts/access.ts`: `assertOrderOf(pool, account, orderId)`: for a non-customer, returns; for a customer, selects `customer_id` from `orders`; a missing row or a different `customer_id` throws `new AppError(404,'not_found','Order not found')`. Same for `assertInvoiceOf` (join `invoices` to `orders`, message `Invoice not found`) and `assertReturnOf` (join `returns` to `orders`, message `Return not found`). The message strings are copied from the stores' own not-found errors so an unknown id answers the same text (check `getInvoice`, `getOrder` and the returns print lookup in their stores and use the same texts).
  - `src/orders/store.ts`: `listOrders(pool, customerId?)` and `listOrderExport(pool, customerId?)` add `WHERE customer_id = $1` when given. Admin and staff call without it.
  - `src/orders/routes.ts`: `GET /api/orders`, `/api/orders.csv`, `/orders` pass `context.account?.role === 'customer' ? account.customerId : undefined`; `GET /orders/:id` and `GET /api/orders/:id/returns` call `assertOrderOf` first. Mark `customerAllowed: true` on: `GET /api/orders`, `GET /api/orders.csv`, `GET /orders`, `GET /orders/:id`, `GET /api/orders/:id/returns`.
  - `src/invoices/routes.ts`: `GET /invoices/:id` and `GET /invoices/:id/print` call `assertInvoiceOf` first, then the existing code (the invoice service is not called for a foreign id). `customerAllowed: true` on both.
  - `src/returns/routes.ts`: `GET /returns/:id/print` calls `assertReturnOf` first. `customerAllowed: true`.
  - `src/web/overview.ts`: the `GET /` route is `customerAllowed: true`; a customer gets `{ redirect: '/orders' }`.
  - `src/accounts/routes.ts`: `GET /api/me` and `POST /api/accounts` read `context.account` (no second lookup); `GET /api/me` is `customerAllowed: true`. `POST /api/accounts` passes `context.account` to `createAccountAs`.
- Run: `bash scripts/test.sh`. Expected: these pass.
- Commit: `feat: customers see their own orders, invoices and returns only`.

## Task 6: customer view of the pages (criteria 5 layout, 8)

Files: `src/web/layout.ts`, `src/app.ts` (viewer context), `src/orders/pages.ts`, `src/orders/routes.ts`, `src/invoices/pages.ts`, `src/invoices/routes.ts`.
- Write first in `test/access-pages.test.ts` (new): as customer A
  - `GET /orders` has no "New order" link and no form or button that changes data (no `method="post"`).
  - `GET /orders/:id` of A has no `method="post"`, no product list (no `/products` option text), no e-mail section (no heading "E-mails" or whatever the section is titled in `src/orders/pages.ts`; test the absence of the section element), the warehouse name still shown.
  - `GET /invoices/:id` of A has no `method="post"`.
  - The navigation of the list, order, invoice pages and of an error page (e.g. `GET /orders/<B's id>`) has an `Orders` link and no link to `/` (Overview), `/products`, `/customers` or the other pages.
  - Admin still sees the full navigation and forms (existing tests cover it; add one check that admin's `/orders` has the "New order" link).
- Implement:
  - `src/web/layout.ts`: `layout()` reads the viewer from `AsyncLocalStorage` (exported from `src/accounts/access.ts`). For a customer, the `<nav>` has only `<a href="/orders">Orders</a>`. No viewer or a non-customer: the full nav as today. `errorPage` uses the same `layout`, so it follows.
  - `src/app.ts`: `AsyncLocalStorage.run(context.account, ...)` around the handler and around `failure()`.
  - `src/orders/pages.ts`: `ordersPage` shows no "New order" link for a customer (read the viewer through the same accessor); `orderPage` takes the customer view: no add-line form, no action forms (place, cancel, ship, invoice, return), no e-mail section (whole section omitted); the warehouse name stays.
  - `src/orders/routes.ts`: `GET /orders/:id` skips `listProducts` and `listEmailsOfOrder` for a customer and passes `undefined` for them.
  - `src/invoices/pages.ts`: `invoicePage` shows no pay form for a customer.
  - Hiding by CSS is not used: the forms are not rendered.
- Run: `bash scripts/test.sh`.
- Commit: `feat: customer view of the order and invoice pages`.

## Task 7: admin and staff unchanged (criterion 3)

Written after Tasks 3 to 6; it is a regression net, so its red step is the staff check against the pre-gate answers recorded in Task 3's run (the admin answers before the change are the existing route tests). Commit with Task 6.

Files: `test/staff-session.test.ts` (new).
- For every route of `buildRoutes()`, with the same spellings (HEAD, PUT, trailing slash, query), a staff session and an admin session get the same status and body as each other, and no 401 or 403 `not_allowed`/`sign_in_required` (an unknown path gets 404 as today). Uses a fixture order and invoice for the ids where the route needs one (the route tests of `test/orders.test.ts` show the fixtures; reuse `test/helpers/orders.ts`).
- Note: the existing route test files run with the admin session through Task 1's helper; this file covers the staff session across the real list.
- Expected: PASS once Tasks 3 to 6 are in place; if an answer differs, fix the gate, not the test.
- Commit: `test: staff sessions answer every route as admin does`.

## Task 8: sign-out and open routes

Covered by Task 2 (criteria 2 and 10). No separate code.

## Task 9: the existing test the spec changes (criterion 1 on existing pages)

Files: `test/accounts.test.ts`, and any test file that calls `createApp` or raw `fetch` against the app without the helper (list them with a Grep for `createApp(` and `fetch(` in `test/`; `test/accounts.test.ts:643` only reads source text and is unchanged).
- Replace `leaves the existing pages answering 200 with no cookie` (lines 474 to 477) with `redirects the existing pages to sign-in with no cookie`: `GET /` with no cookie answers 303 to `/sign-in`; `GET /api/products` with no cookie answers 401 `sign_in_required`. The requests use the helper with `session: false` (Task 1 option).
- Test files that bypass the helper get a session cookie or use the helper.
- Done in the same green commit as Task 3 (see Task 3's commit line).

## Task 10: docs (criterion 12)

Files: `docs/api.md`, `README.md`.
- Test first in `test/accounts.test.ts` (the documentation tests at lines 671 to 682): add `it('names the open routes in both files')`: `README.md` and `docs/api.md` contain `GET /health`, `GET /sign-in`, `POST /sign-in`, `POST /api/sign-in`, `POST /api/sign-out`, and the phrase "every other route needs a session" (case-insensitive). Expected FAIL first.
- `docs/api.md`: replace the sentence "Only `GET /api/me` and `POST /api/accounts` require a session" with the rule of the spec (open routes; every other route needs a session; a customer sees only its own orders, invoices and returns; a customer's other calls answer 403 `not_allowed`). Errors table: `sign_in_required` for every route; `not_allowed` for customer calls; `not_found` for another customer's objects. Keep the mentions of `GET /api/me` and `POST /api/accounts` (the existing test at line 677 requires them in both files).
- `README.md` line 5: replace the sentence about anyone who can reach the application with the same rule and the open-route list.
- `README.md` "Run it" steps and the settings table (lines 43 and 44): `ADMIN_EMAIL` and `ADMIN_PASSWORD` must be set on the first start; the steps add both.
- Run: `bash scripts/test.sh`.
- Commit: `docs: sign-in rule, open routes and customer rights`.

## Task 11: build and final check

- Run `npm run build`. Expected: passes.
- Run `bash scripts/test.sh` once more. Expected: passes, including the invoice service tests.
- Confirm no file outside `src/`, `test/`, `docs/`, `README.md` changed (no `zforge.yaml`, `.claude/**`, `.zforge/**`, `.github/**`).
- No commit needed beyond the task commits.

## Risks and checks for the build

- Lockout: the test helper creates the admin session; the README steps set `ADMIN_EMAIL`/`ADMIN_PASSWORD`.
- A route added later is refused to customers by default (no `customerAllowed` flag): Task 4 covers it.
- The DB-down test (Task 2) must not depend on timing beyond the 2 s check timeout of `/health`.
- Queries in Task 5 must be parameterised; no string concatenation of ids.
- Do not log the session token, the email of a customer or the password.
