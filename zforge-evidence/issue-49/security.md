# Security review: issue 49

Scan performed: the diff against origin/main was read by hand, with the spec's threat list as the checklist.

- Injection: the new customer filters in `listOrders` and `listOrderExport` use a bound parameter (`$1`). The ids in paths are parsed by `findRoute` as positive whole numbers before a handler runs. No request text is concatenated into SQL. Result: no issue found.
- Access control: the gate in `src/app.ts` denies by default for customers, and each listed handler checks the owner (`assertOrderOf`, `assertInvoiceOf`, `assertReturnOf`) before it calls another service or changes data. Every data-changing route is unlisted for customers. Result: no issue found.
- Authentication and sessions: one session lookup per request through `findSessionAccount`. An expired session counts as none. The open routes are exact method and path pairs. Result: no issue found.
- Information disclosure: a foreign object gets the same 404 text as an unknown one. An unknown path gets 403 for a customer and 404 for staff or admin, so a customer cannot tell which paths exist, and the 403 says nothing about objects. Customer error pages carry no overview link. Result: no issue found.
- Secrets in code or logs: no logging was added or changed. The test role variable `ZFORGE_TEST_ROLE` is read only by `test/helpers/app.ts`, never by `src/`, so no setting can switch the gate off in the application. The test passwords are fixed test values, not secrets. Result: no issue found.
- Dependencies: `package.json`, the lock files and the Python service are not in the diff. No package was added. Result: no change.
- Unsafe deserialization and command execution: none added. Request bodies still go through the existing `readFields`, with its size limit. Result: no issue found.
- Cross-site requests: the foreign Origin check still runs first for every POST, before the body and session checks. Result: no issue found.

Open items, not security defects: see `review.md`, findings 2 and 3.
