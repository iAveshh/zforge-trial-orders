# Security review: issue-42, warehouse of each order

scan performed. Read by hand: `git diff origin/main...HEAD` on the source, migration and docs files (src/orders/store.ts, src/orders/pages.ts, src/returns/store.ts, db/migrations/012_order_warehouse.sql, docs/api.md).

- Injection: all new SQL uses bound parameters ($1 to $4); the new migration has no user input. The warehouse name shown on the order page goes through the `html` template in src/web/html.ts, which escapes &, <, >, " and '. Result: no injection found.
- Authorization and authentication: no route, guard or role check was added or changed. The place, ship and return calls keep their existing handling. Result: no change in access.
- Secrets in code or logs: no secret, token or environment value is added. Error messages name the product code, the warehouse name and quantities, all of them stored data. Result: none found.
- Dependency changes: package.json and the lock file are not in the diff. Result: none.
- Unsafe deserialization or command execution: none added. Result: none found.
- Data integrity: shipping still locks product_stock rows in product order and re-checks the quantity in the conditional update; the stale-choice risk is documented in spec.md and is handled by refusing with not_enough_stock. Result: no defect found.

Result: no security finding.
