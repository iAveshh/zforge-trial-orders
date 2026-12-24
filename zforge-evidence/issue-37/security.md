# Security review: import price list prices from CSV (issue-37)

Scan performed: yes. Read by hand from `git diff origin/main...HEAD` (no `/security-review`).

- Injection: the product lookup is `SELECT id, code FROM products WHERE code = ANY($1::text[])` with the codes passed as a parameter. The upsert reuses `PRICE_UPSERT_SQL` with bound parameters. No SQL is built from file text. Result: no injection found.
- Authorization and authentication: the route follows the existing price-list routes (origin check for POST, body size limit, id range check before the database). No new access path was added. Result: unchanged from the existing `POST /api/price-lists/:id/prices` behaviour.
- Secrets in code or logs: no secrets, tokens or environment values are added. Error messages name the line and a reason only, never a code or price from the file (checked in `parseImportCsv` and `importPrices`). Result: none found.
- Dependency changes: `package.json` and lock files are not in the diff. Result: no new dependencies.
- Unsafe deserialization or command execution: the CSV is only read by a pure string parser; no `eval`, no shell, no `JSON.parse` of file content beyond the existing body parsing. Result: none found.
- Denial of service: the body is capped at 100 KB and the `csv` field at 100,000 characters; parsing is linear in the text length; the product lookup is one query for at most the number of lines in the file. Result: bounded.
- Input handling: a NUL character in a code is refused; codes are capped at 40 characters; prices are capped at 0..10,000,000 cents. Result: no gap found.

Conclusion: no security finding in this change.
