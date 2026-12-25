# Security review of issue-94 (customer search on the order list)

Scan performed. Read by hand from `git diff origin/main...HEAD` (the `/security-review` command was not used). Scope: `src/orders/search.ts`, `src/orders/store.ts`, `src/orders/routes.ts`, `src/orders/pages.ts`, and the tests added for them.

## Items examined

- Injection (SQL): the search text is passed as a bound parameter (`$n`) in `listOrders`. Its LIKE wildcards (`%`, `_`, `\`) are escaped by `escapeLike`, and the SQL carries an explicit `ESCAPE '\'`, which is a constant. The text is never concatenated into SQL. Result: no injection path. Covered by "matches a literal percent sign, underscore and backslash" and "matches a name with an apostrophe as text".
- Injection (HTML / reflected XSS): the search text is placed in the `value` attribute of the search field and in the sort links. The field goes through the existing HTML template helper, which escapes it; the sort links use `encodeURIComponent` and are escaped by the same helper (`&` written as `&amp;`). Covered by "shows the trimmed search text in the search field, escaped" and "keeps the search in each sort link, escaped". Result: no XSS path found.
- Authorization (access control): the search only narrows the rows an account could already list, because its condition is joined with AND to the account's own-orders condition. A customer account searching another customer's name gets no rows. Covered by "keeps a customer account to its own orders under a search". The `/api/orders` and CSV routes are unchanged. Result: no widening of access.
- Authentication: no change to sign-in, sessions, cookies or the access gate. Route flags for `GET /orders` are unchanged.
- Secrets in code or logs: no secret, token or environment value is added. The test file uses a fixture email and a fixture password string for a test account only; these are not real credentials. No new logging is added.
- Dependency changes: none. `package.json` and the lockfile are not in the diff.
- Unsafe deserialization or command execution: none. The query string is read with `URLSearchParams`; no `eval`, no shell, no `JSON.parse` of user input is added.
- Resource use: the search text has no server-side length limit (the `maxlength="100"` is a browser hint only). A long value is bound as a single parameter and only matches fewer rows; the URL length limit of the server bounds it. Result: low risk, noted, no change required.

## Result

No issues found. All items above examined; no finding requires a fix.
