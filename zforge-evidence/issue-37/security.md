# Security review: import prices from CSV (issue-37, PR 63)

Scan performed. Reviewed by reading `git diff origin/main...HEAD` (src/price-lists/import.ts, routes.ts, store.ts; docs/api.md; tests).

- Injection: the product lookup uses `WHERE code = ANY($1::text[])` with the codes passed as a bound parameter; the upsert reuses the parameterised PRICE_UPSERT_SQL. No string is built into SQL. Result: no injection found.
- Authorization and authentication: the route is registered in the same router as the other price-list writes, so the existing origin check (403 foreign_origin) applies. The route is covered by the foreign_origin test. The app has no per-user auth in this change; no new auth surface is added. Result: nothing new, consistent with the existing routes.
- Secrets in code or logs: no secret, token or environment value is read or written. Error messages carry only the line number and a fixed reason; no code or price from the file is echoed (test "does not copy the code or the price of a bad line into the reason"). No logging of the CSV text was added. Result: none found.
- Dependency changes: none. The diff touches no package.json or lock file. Result: none.
- Unsafe deserialisation or command execution: the file is parsed as plain text by a hand-written parser; there is no eval, no JSON revival of user data beyond the existing body parser, and no child process. Result: none found.
- Resource limits: the body is capped at 100 KB (413), the csv field at 100,000 characters (400), and each code at 40 characters. Prices are bounded to 10,000,000 cents, so no integer overflow. Result: bounded.

Result: no security finding in this change.
