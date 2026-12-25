# Review of issue-105 (only admins cancel a placed order)

## Spec compliance

Each acceptance criterion of the spec was checked against the diff against origin/main and the test names in test/cancel-rights.test.ts:

- AC1 to AC11: the staff check in cancelOrder (src/orders/store.ts) runs after lockOrder and before the invoice check. The order page hides the placed-order cancel button for non-admin viewers (src/orders/pages.ts, actions). Each criterion has a test in test/cancel-rights.test.ts, and the workflow test run passed.
- AC12: scripts/test.sh and npm run build both exited 0 (test-result.json).

## Correctness

- cancelOrder now calls lockOrder and canMove directly instead of checkMove. This keeps the not-found error (lockOrder throws notFound) and the wrong_status conflict. checkMove is still used by placeOrder and shipOrder, so it is not dead code.
- The staff check reads the status while the row is locked, so a concurrent place or ship cannot slip past it.
- The customer path: the route layer refuses customers with 403 not_allowed before cancelOrder runs. Criterion 8 is covered by a test.
- The form route shares the action helper, so it gets the same check (criterion 2).

## Code quality

- No dead code, no unrelated changes. The diff touches only the cancel path, the order page, docs (README.md, docs/api.md) and the tests that cancelled placed orders with a staff session.

## Findings

- Open (nit, not fixed): the staff check in cancelOrder is `viewer === 'staff'`, so a viewer that is undefined or a future role would skip it. Customers are refused earlier and no route passes such a role today, so it is not reachable now. Suggested later: fail closed by allowing only `admin` to cancel a placed order. Not fixed here because it changes code at verify and needs its own tests.
- No defects found in the spec compliance, correctness or code quality checks above.
