# Security review: issue-4 (search products by name or code)

Scan performed: manual review of the diff (parent of 352e294 to HEAD) by reading the code. The `/security-review` skill was denied by the permission mode in this run, so no automated scan ran. Examined:

- Injection (SQL): the search text is the bound parameter `$1` in `pool.query`; no SQL string is built from it. Result: no issue.
- Injection (HTML / XSS): the search value and product fields are rendered through the `html` template, which escapes them. Tests check that `<b>` and `<i>` tags are shown as text in the search box and the table. Result: no issue.
- Input limits: the search text is trimmed and refused above 200 characters or when it contains a NUL byte, on the page and the API. Result: no issue.
- Denial of service: a substring scan over a few hundred rows; the 200-character cap bounds the input. No new endpoint or unbounded work. Result: no concern at this scale.
- Authorization and authentication: the change adds no sign-in and no access rule. The application has no sign-in (README), so the search is open to anyone who can reach the page, as are the existing product routes. Result: unchanged from the existing application; noted, not changed by this issue.
- Secrets: no secrets, tokens or environment values are added or printed in the diff or the evidence. Result: no issue.
- Dependencies: no change to `package.json` or the lock file in the diff. Result: no new dependency.
- Unsafe deserialization or command execution: none added; the query string is parsed with `URLSearchParams`. Result: no issue.
- Request path handling: `src/app.ts` splits the query string by index, so a path such as `//` cannot throw outside the error handler; the test "answers a request whose path starts with two slashes" covers it. Result: no issue.

Result: no findings requiring a fix.
