# Security review: returns web page (issue-31)

Scan performed. Read `git diff main...HEAD` for the source files: `src/orders/pages.ts`, `src/orders/routes.ts`, `src/returns/routes.ts`, `src/returns/store.ts`, and the tests added.

- Injection (SQL): `listReturnRows` and `returnRowsOf` use a parameterized query (`$1` bound to the order id). No new string-built SQL. Result: no issue.
- Injection (HTML / XSS): the new section is built with the `html` tagged template, which escapes interpolated values. Store text (condition, product names, codes, refund time) goes through it. The form action ids are numbers from the store. Result: no issue.
- Cross-site request forgery: the two new POST routes (`/orders/:id/returns`, `/returns/:id/refund`) are covered by the global Origin check in `src/app.ts` (`isForeign`, answers `foreign_origin`). Tests cover a foreign Origin on both routes. Result: no issue.
- Authorization and authentication: the routes add no new access path. They use the same store functions as the API (`recordReturn`, `refundReturn`), and the order page already has no auth beyond the existing app setup. No change to who may act. Result: no change in access.
- Input validation: form fields are read through `formWhole` (rejects text and fractions) and `readReturn` (checks the state and the lines). Path ids are checked by the store (`not_found` for a malformed id), and `getOrder` runs before the redirect is built. The redirect targets are built from a numeric id, so no open redirect. Result: no issue.
- Secrets in code or logs: no secret, token or environment value is added in the diff. Errors shown on the page are the store's messages; no stack trace reaches the page. Result: no issue.
- Dependency changes: none. No `package.json` or lock file change in the diff. Result: no issue.
- Unsafe deserialization or command execution: none in the diff. Result: no issue.
- Money and stock: the refund goes through `refundReturn` and the stock change through `recordReturn`, the same functions as the API, so the page cannot pay or restock differently from the API. Result: no issue.

Result: no security finding. Nothing was changed in this stage.
