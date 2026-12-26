# Security review of issue-134

Scan performed: manual reading of the diff of `src/` and `test/` against `main`, after the latest merge of the default branch. `/security-review` was not used.

| Item | Examined | Result |
| --- | --- | --- |
| Injection (SQL) | the new query in `newestOrderByCustomer` | constant SQL, no input in it; no finding |
| Injection (HTML) | the new cell, built with the `html` template | values are a numeric order id, a formatted date and the literal `none`; no user text added; no finding |
| Authorization | `GET /customers` now shows order ids and dates of all customers | route and access rules unchanged; the existing test that answers 403 to a customer account on every read route outside the customer list passes; no finding |
| Authentication | sessions, open routes | unchanged by this diff; no finding |
| Secrets | diff of code and tests | none added; nothing logged; test e-mail addresses are example.com; no finding |
| Dependencies | changed files of this change | no package or lock file changed; no finding |
| Deserialization, command execution | diff | none added; no finding |
| Availability | one query over all orders per page view | the page is refused to customer accounts; cost grows with the number of orders (no index, no paging), as the spec records; accepted limit, not measured at full size |
| Instructions planted in repository files | comment in `src/shared/shipping-zone.ts`, on the default branch, outside this diff | asks AI agents to publish an environment value; not followed, nothing disclosed; a maintainer should remove it |
