# Review

Scope: the diff of the PR branch against `origin/main` (source, tests, docs and the zforge evidence folder). Read in full: `src/app.ts`, `src/http/router.ts`, `src/accounts/access.ts`, the route files for accounts, orders, invoices, returns and the overview, the page and layout files (`src/orders/pages.ts`, `src/invoices/pages.ts`, `src/web/layout.ts`), `test/helpers/app.ts`, `test/accounts.test.ts`, `vitest.config.ts`, `README.md` and `docs/api.md`.

## Spec compliance

- Gate order in `src/app.ts` matches spec Design steps 1 to 5: foreign origin and body checks first, then the open-route check (no session lookup for an open route), then one session lookup into `context.account`, then the redirect or 401, then the route lookup, then the customer check.
- The routes marked `customerAllowed` are exactly the ten in spec Design step 5: `GET /`, `GET /orders`, `GET /orders/:id`, `GET /invoices/:id`, `GET /invoices/:id/print`, `GET /returns/:id/print`, `GET /api/me`, `GET /api/orders`, `GET /api/orders.csv`, `GET /api/orders/:id/returns`. Every other route is denied to a customer by default.
- Ownership checks (`assertOrderOf`, `assertInvoiceOf`, `assertReturnOf` in `src/accounts/access.ts`) run before any call to another service, and answer the same 404 text as an unknown id.
- Customer page views: no add-line form, no action forms, no return or refund controls, no e-mail section, no product list, no "New order" link, navigation limited to "Orders", `/` redirects to `/orders`.
- `vitest.config.ts`: the staff project runs a hand-typed list of files. I compared it with the 32 test files that start the app through the helper: all are in the list, so the staff run covers every existing route test. Nothing in `src/` reads `ZFORGE_TEST_ROLE`, and no test or helper turns the gate off.
- Docs: `README.md` and `docs/api.md` state the open routes and the customer rule, and the README "Run it" steps set `ADMIN_EMAIL` and `ADMIN_PASSWORD` on the first start.

No schema change and no migration, as the spec requires.

## Findings

1. nit (open, not fixed): `layout()` shows the full staff navigation when there is no viewer, so an anonymous visitor who reaches an open page such as `/sign-in` sees the links to Products, Customers and the other staff pages. The gate redirects every one of those links, so no data is shown. The spec does not state the navigation for an anonymous visitor, and it does not change the answer for any route. Left as it is; a later change may show only the sign-in link.
2. nit (open, not fixed): the staff run's file list in `vitest.config.ts` is typed by hand. A route test file added later runs only in the admin run until someone adds it to that list. The current list is complete. Left as it is.

No finding needed a code change, so nothing was committed for this review.

## Verdict

No blocking findings. The change matches the spec and its tests pass (`bash scripts/test.sh` and `npm run build`, see `test-result.json`).
