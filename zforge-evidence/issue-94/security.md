# Security review of issue-94 (customer search on the order list)

scan performed

Diff reviewed: `git diff main...HEAD` on `zforge/issue-94`, the change files in `zforge-work/changed-files.txt` (`src/orders/pages.ts`, `src/orders/routes.ts`, `src/orders/search.ts`, `src/orders/store.ts`, and the tests). Read by hand. Checked against each item:

- Injection (SQL): the search text is a bound query parameter (`$n`) in `listOrders` (`src/orders/store.ts`). It is never concatenated into SQL. LIKE wildcards `%`, `_` and `\` are escaped by `escapeLike` (`src/orders/search.ts`), and the clause uses an explicit `ESCAPE '\'`. Result: no injection; the match is literal. Pass.
- Injection (HTML / XSS): the search text is shown in the input's `value` attribute and in the page through the existing `html` template, which escapes it. Tests cover a quote, `&`, `<` and literal wildcards. Result: no XSS. Pass.
- Injection (URL): search text in sort and status links is built with `encodeURIComponent`, so `&`, `=` and `#` cannot add or change parameters. `sort` and `status` are fixed known values (`parseSort`, `parseStatusFilter`). Pass.
- Authorization: [REDACTED], combined with AND. A customer searching for another customer's name gets no rows (test "keeps a customer account to its own orders under a search"). The `/api/orders` and `/api/orders.csv` routes call `listOrders` without a search and are unchanged. Pass.
- Authentication: no change to sign-in, sessions or the access gate. Pass.
- Secrets in code or logs: no secret, token or environment value is added in the change. The search text is not logged by this change. Pass.
- Dependencies: no change to `package.json` or `package-lock.json` in this change. Pass.
- Unsafe deserialization or command execution: none added. Pass.
- Denial of service (noted): the server does not cap the search length; the browser `maxlength="100"` is only a hint. A long value is a bound parameter for an `ILIKE` scan on `customers.name` and only matches fewer rows. The HTTP server's URL length limit bounds the input. Not a new exposure beyond the existing list query. Accepted; noted as a nit in `review.md`.

Result: no security defects found in the change.
