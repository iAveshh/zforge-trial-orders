# Security review: issue-42 (warehouse of each order)

Scan performed: yes. Read `git diff origin/main...HEAD` by hand. `/security-review` was not called.

- Injection: every new SQL value is a bound parameter (`$1`..`$4`, `$2` in the returns insert and the ship message lookup). The warehouse name appears only in the error message text, which is built from database data and sent as JSON. Result: no injection path found.
- Authorization and authentication: no route, guard or session code changed. Placement, shipment and returns keep their existing checks (`checkMove`, return rules). Result: unchanged.
- HTML output: the order page's new `Warehouse` line uses the `html` tag in `src/web/html.ts`, which escapes every value, so a warehouse name with markup is shown as text. Result: no XSS path found.
- Secrets: no secret, token, password or environment value added to code, tests, docs or evidence. The test database URL is read from the environment. Result: none found.
- Dependencies: no `package.json`, lockfile or install script changed in the diff. Result: no dependency change.
- Deserialization and command execution: none added. Result: none found.
- Data integrity: the migration refuses to run unless exactly one warehouse is named `Main`, so no placed order is left without a warehouse. Shipment and return use the order's warehouse, so stock is not written to an unrelated warehouse.

Result: no security finding.
