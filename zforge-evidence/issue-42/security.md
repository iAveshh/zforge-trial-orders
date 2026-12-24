# Security review: issue-42 (warehouse of each order)

Scan performed: yes. Read `git diff origin/main...HEAD` by hand in the verify stage. `/security-review` was not called.

- Injection: every new SQL value is a bound parameter (`$1` to `$4` in placement, shipment and returns, including the shipment shortage lookup). The warehouse name appears only in the error message, which is built from database data and sent as JSON. Result: no injection path found.
- Authorization and authentication: no route, guard or session code changed. Placement, shipment and returns keep their existing checks (`checkMove`, return rules). Result: unchanged.
- HTML output: the order page's new Warehouse line uses the `html` tag in `src/web/html.ts`, which escapes values, so a warehouse name containing markup is shown as text. Result: no XSS path found.
- Secrets: no secret, token, password or environment value added to code, tests, docs or evidence. The test database URL is read from the environment. Result: none found.
- Dependencies: no `package.json`, lockfile or install script changed in the change. Result: no dependency change.
- Deserialization and command execution: none added. Result: none found.
- Data integrity: the migration refuses to run unless exactly one warehouse is named `Main`, and backfills placed orders only. Shipment and returns use the order's warehouse, so stock is not written to an unrelated warehouse.
- Input handling: the add-line API ignores any warehouse sent with a line (test "ignores a warehouse sent with a line"), so a client cannot pick a warehouse through that path.

Result: no security finding.
