# Security review: customer prices web page (issue-36)

Scan performed: yes. Read by hand from `git diff origin/main...HEAD -- src test` (no `/security-review` run).

- Injection (SQL): all new queries use bound parameters (`$1`, `$2`, `$3`) in `src/price-lists/store.ts`; `listPriceListNames` has no user input. Result: no issue.
- Injection (HTML/XSS): all values go through the `html` template, including list names, product names and codes, and the layout title. No `unsafe` insertion. Test "escapes the name of the list" covers it. Result: no issue.
- Authorization and authentication: the new pages and form routes follow the existing pages, which have no login (spec, Risks). Form posts pass through the existing origin check (test "refuses a form sent from another site"). Result: unchanged from the app's existing model; no new exposure beyond it.
- Input validation: `productId`, `priceListId` and the id path parameters go through `formWhole`, `readWhole` and `checkId` before any store call; the price goes through `parseHundredths`. Non-numeric and out-of-range values are refused. Result: no issue.
- Secrets in code or logs: no secret, token or environment value added in `src` or `test`. The error messages contain no values from the environment. Result: no issue.
- Dependency changes: `package.json` and the lockfile are not in the diff. Result: none.
- Unsafe deserialization and command execution: none added. Result: none.
- Path and id handling: ids outside 1..MAX_ID return 404 before the database (tests "answers 404, not 500, for the id %s"). Result: no issue.

Overall: no security finding.
