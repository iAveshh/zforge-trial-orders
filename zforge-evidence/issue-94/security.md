# Security review of issue-94 (customer search on the order list)

scan performed

Diff reviewed: `git diff main` on `zforge/issue-94`: `src/orders/pages.ts`, `src/orders/routes.ts`, `src/orders/search.ts`, `src/orders/store.ts`, and the tests. Read by hand. Checked against each item:

- Injection (SQL): the search text is a bound query parameter (`$n`) in `listOrders` (`src/orders/store.ts`). It is never concatenated into SQL. The LIKE wildcards `%`, `_` and `\` are escaped by `escapeLike` (`src/orders/search.ts`), and the clause uses an explicit `ESCAPE '\'`. Result: no injection; the match is literal. Pass.
- Injection (HTML / XSS): the search text is shown in the input's `value` attribute and in the sort and status links through the existing `html` template, which escapes it; links use `encodeURIComponent`. Tests cover a quote, `&` and `<`. Result: no XSS. Pass.
- Injection (URL): `sort` and `status` in links are fixed known values (`parseSort`, `parseStatusFilter`); the search is URL-encoded, so `&`, `=` and `#` cannot add or change parameters. Pass.
- Authorization: [REDACTED], combined with AND. A customer searching for another customer's name gets no rows (test "keeps a customer account to its own orders under a search"). `/api/orders` and `/api/orders.csv` call `listOrders` without a search and are unchanged. Pass.
- Authentication: no change to sign-in, sessions or the access gate. Pass.
- Secrets in code or logs: no secret, token or environment value is added. The search text is not logged by this change. Pass.
- Dependencies: no change to `package.json` or `package-lock.json` in this change. Pass.
- Unsafe deserialization or command execution: none added. Pass.
- Denial of service (noted): the server does not cap the search length; `maxlength="100"` is only a browser hint. A long value is a bound parameter for an `ILIKE` scan on `customers.name` and only matches fewer rows; the HTTP server's URL length limit bounds the input. Not a new exposure beyond the existing list query. Accepted; noted as a nit in `review.md`.

Result: no security defects found in the change.
