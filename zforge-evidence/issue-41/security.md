# Security review: issue-41 (warehouse stock), diff against origin/main

Scan performed: yes. Read `git diff origin/main...HEAD` for src, db, docs and tests by hand.

- Injection: every new SQL statement uses bound parameters ($1, $2, $3). The warehouse name comparison uses constant strings. The migration uses no user input. Result: none found.
- Authorization and authentication: no change to the auth model. The new POST /api/products/:id/stock is a write like the other POST /api routes; docs/api.md lists the foreign_origin check for it, and the router's origin check is not changed by this diff. I did not re-read the router code itself for this route. Result: no new exposure in the diff.
- Input validation: warehouseId is checked for an integer from 1 to MAX_ID; quantity from 0 to 1,000,000; the product id is checked against MAX_ID before the query. Result: no out-of-range integer reaches the database.
- Error messages: the not-found and foreign-key messages name only the field or the product. The not_enough_stock message contains the product code and the stock number, as it did before this change. Result: no secret or internal detail added.
- Secrets in code or logs: none in the diff. No environment values, tokens or credentials added. Result: none found.
- Dependencies: no package.json or lockfile change in the diff. Result: no dependency change.
- Unsafe deserialization or command execution: none added. Result: none found.
- Concurrency: a count can overwrite a concurrent shipment's decrement (absolute-count behaviour). This is a documented, accepted behaviour in the spec and docs/api.md, and it cannot make a quantity negative (CHECK quantity >= 0 and the conditional UPDATE). Result: accepted, documented.

No security finding.
