# Security review: issue-4 (product search)

Scan performed, by hand. The `/security-review` skill was denied in this run (the permission mode refused the Skill call), so this is a manual read of the diff against origin/main, not the tool's output. It was not worked around.

Scope: src/app.ts, src/http/router.ts, src/products/routes.ts, src/products/store.ts, docs/api.md, test/products-search.test.ts.

- Injection (SQL): the search text is a bound parameter (`$1`) in `listProducts`; no SQL is built from it. Result: no issue.
- Injection (HTML/XSS): the search text is shown in the search box value and product names are shown in the table; both go through the `html` template, which escapes them. Tests show markup as text. Result: no issue.
- Input limits: `readText` trims, refuses text over 200 characters and refuses NUL bytes on both `/products` and `/api/products`. Result: no issue.
- Authorization: [REDACTED], so the page and API are open as before. Result: no change in access.
- Authentication: not applicable; no credentials are handled by this change.
- Secrets in code or logs: no secrets, tokens or environment values in the diff; no new logging. Result: no issue.
- Dependency changes: none (no package.json or lockfile change). Result: no issue.
- Unsafe deserialization: none; the query string is read with `URLSearchParams`. Result: no issue.
- Command execution: none added. Result: no issue.
- Denial of service: one `strpos` over a few hundred rows; the input is capped at 200 characters. Result: acceptable.
- Path handling: the query is split from the path before routing; a path starting with `//` is handled without throwing (tested). Result: no issue.

Result: no security findings from the manual read.
