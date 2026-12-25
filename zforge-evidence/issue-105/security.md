# Security review of issue-105 (only admins cancel a placed order)

Scan performed: yes. The diff against origin/main was read by hand. The changed files are src/orders/store.ts, src/orders/routes.ts, src/orders/pages.ts, README.md, docs/api.md and the tests.

- Injection: the change adds no SQL built from input. The only new query is the existing parameterised lockOrder call (`WHERE id = $1`). The order page output goes through the existing html template. Result: no issue.
- Access control: the cancel check uses the signed-in user's rights, not the page. The existing route guard sets those rights. Customers are refused before cancelOrder runs. The page button is a convenience only; criterion 1 and 2 test the API and form directly. Result: no issue.
- Authentication: no change to sign-in, sessions or cookies. Result: no issue.
- Secrets in code or logs: no secrets, tokens or environment values in the diff. The error text "Only an admin can cancel a placed order" contains no user data. Result: no issue.
- Dependency changes: no change to package.json or the lock file. Result: no issue.
- Unsafe deserialization or command execution: none added. Result: no issue.
- Race conditions: the status read and the cancel run in one transaction with FOR UPDATE on the order row, so a concurrent place or ship cannot bypass the staff check. Result: no issue.

Findings: none.
