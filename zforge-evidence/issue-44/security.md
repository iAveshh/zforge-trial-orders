# Security review: warehouses page (issue-44)

Scan performed. Read the diff against origin/main by hand (no /security-review).

- Injection (SQL): listWarehouseProducts and getWarehouse/transfer paths use parameterised queries ($1). Result: no string-built SQL in the diff.
- Injection (HTML/XSS): page values (warehouse and product names, codes, cities) go through the html template, which escapes them. Tests show markup is shown as text. Result: no unescaped output.
- Cross-site POST: the new POST routes run through the existing isForeign check in src/app.ts, which runs for every POST. Result: covered.
- Authorization and authentication: the app has no user authentication in this code; the new pages follow the existing unauthenticated routes (products, stock report). Result: no new access control to bypass; nothing added here changes that.
- Path and form tampering: the transfer source comes from the path; fromWarehouseId in the posted form is overridden (test covers this). Ids go through formWhole and the router refuses malformed ids. Result: no tampering path found.
- Secrets in code or logs: none in the diff; no environment values read or printed. Result: none found.
- Dependencies: no package.json or lockfile change in the diff. Result: no new dependency.
- Unsafe deserialization or command execution: none added. Result: none found.

No finding. Nothing left open.
