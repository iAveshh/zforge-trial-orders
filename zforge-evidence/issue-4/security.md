# Security review: issue-4 (product search)

Scan performed, by hand. The `/security-review` skill was denied in this run (the permission mode refused the Skill call), so this is a manual read of the diff against `main`, not the tool's output. It was not worked around.

Scope: branch head b36c0ae against `main`. The source files `src/app.ts`, `src/http/router.ts`, `src/products/routes.ts` and `src/products/store.ts`, and `docs/api.md` and `test/products-search.test.ts`, were read in this stage.

- Injection (SQL): the search text is a bound parameter (`$1`) in `listProducts`; no SQL is built from it. Result: no issue.
- Injection (HTML/XSS): the search text is shown in the search box value and product names are shown in the table; both go through the `html` template, which escapes them. Tests show markup as text. Result: no issue.
- Input limits: `readText` trims, refuses text over 200 characters and refuses NUL bytes on both `/products` and `/api/products`. Result: no issue.
- Authorization: [REDACTED], session, password, token, authorization, cookie, login, role, admin, permission and forbidden found no sign-in, role or permission code. The only access check is the Origin check on POST requests (`isForeign` in `src/app.ts`), which this change does not touch; the search is a GET and changes no state. The only "token" is the invoice card-token payment field, which is unrelated. Result: no change in access.
- Authentication: not applicable; no credentials are handled by this change, and the search of `src/` found no authentication code.
- Secrets in code or logs: no secrets, tokens or environment values in the diff; no new logging. Result: no issue.
- Dependency changes: none (no package or lockfile change). Result: no issue.
- Unsafe deserialization: none; the query string is read with `URLSearchParams`. Result: no issue.
- Command execution: none added. Result: no issue.
- Denial of service: one `strpos` over a few hundred rows; the input is capped at 200 characters. Result: acceptable.
- Path handling: the query is split from the path before routing; a path starting with `//` is handled without throwing (tested). Result: no issue.

Result: no security findings from the manual read.
