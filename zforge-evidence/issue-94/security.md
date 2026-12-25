# Security review of issue-94: search the order list by customer

Scan performed: read the diff against `main` by hand (`src/orders/pages.ts`, `src/orders/routes.ts`, `src/orders/search.ts`, `src/orders/store.ts`, and the tests). No `/security-review` was run.

Items examined:

- Injection (SQL): the search text is passed as a bound parameter (`$n`). The LIKE pattern is built in JavaScript from the escaped text and is never concatenated into the SQL string. The `ESCAPE '\'` clause is a fixed literal. Result: no injection.
- Injection (HTML and URL): the `customer` value in the input's `value` attribute and in the sort and status links goes through the template helper (HTML escaping), and the links use `encodeURIComponent`. Tests check quotes, `<` and `&`. Result: no injection.
- Access rules (who may see which orders): the existing customer scope in the route is applied before the search, so the search only narrows the orders a caller may already see. Test: a customer account searching another customer's name gets no rows. Result: no change to authorization.
- Authentication: no change to sign-in, sessions or the access gate. The route is the existing `GET /orders`. Result: no change.
- Secrets in code or logs: no secret, token or environment value is added. The search text is not logged. Result: none found.
- Dependencies: no package or lock file changed. Result: no new dependency.
- Unsafe deserialization or command execution: none added; the query string is read with `URLSearchParams`. Result: none found.
- Denial of service: the search text is capped at 100 characters in the form only; the server does not reject longer values. A long value only runs one parameterised `ILIKE`. Result: acceptable for this change; noted, not a defect.

Result: no security findings.
