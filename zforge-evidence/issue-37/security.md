# Security review: import price list prices from CSV (issue-37)

scan performed

Reviewed by reading the diff against origin/main (src/price-lists/import.ts, routes.ts, store.ts; docs/api.md; tests). Items examined:

- Injection: the product lookup and the upsert are parameterised (`$1`, `$1::text[]`, `PRICE_UPSERT_SQL`). Codes and prices from the file are never concatenated into SQL. Result: no issue.
- Authorization and authentication: the route is a POST under `/api/`, so src/app.ts applies the same origin check (403 `foreign_origin`) and JSON body read as every other POST. The route adds no new access rule; the API has no authentication layer beyond this, the same as the existing price-list routes. Result: no change in access.
- Input size and resource use: the body is limited to 100 KB (src/http/body.ts, 413 `too_large`), the `csv` field to 100,000 characters, and codes to 40 characters. The parser is linear in the text length. Result: no issue found.
- Error messages: reasons are fixed strings and carry only the line number; no code or price from the file is echoed (covered by a test in test/price-lists-import.test.ts). Result: no information leak.
- Secrets and logging: the diff contains no secrets, tokens, environment values or new log lines. Result: none found.
- Dependency changes: no change to package.json or the lock file in the diff. Result: none.
- Unsafe deserialization and command execution: the CSV is parsed by a hand-written string parser; there is no `eval`, no `Function`, no shell call and no file-system access. Result: none found.
- Transactions: all writes go through one `inTransaction` client, and checks run before the first write, so a rejected file changes nothing. Result: no issue.

Result: no findings.
