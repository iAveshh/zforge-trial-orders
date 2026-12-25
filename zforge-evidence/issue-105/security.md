# Security review of issue-105

Scan performed. The diff against `main` was read by hand.

- Injection: `cancelOrder` uses the existing `lockOrder` and `inTransaction` helpers with parameterised SQL (`$1`). The change adds no new query and no string built from input. Result: no issue.
- Access control: the cancel rule is checked inside the transaction, so a concurrent place or ship cannot get past it. Staff are refused a cancel of a placed order with 403 not_allowed; admins keep their rights. Customers are refused by the router, because the action helper does not set customerAllowed. The page only shows the button to staff and admins (the staff check in orderPage). Result: no weakening; the check is stronger than before.
- Authentication: no change to sign-in, sessions or cookies. Result: not affected.
- Secrets in code or logs: the diff adds no secret, token or environment value. The test helper adminSession creates a test account with a fixed test password and a helper.example.com e-mail, and only in the test database. Result: no secret in the production code path.
- Information disclosure: the new 403 message ("Only an admin can cancel a placed order") does not show any other data. Result: no issue.
- Dependencies: package.json and package-lock.json are not changed by this diff. Result: no new dependency.
- Unsafe deserialization and command execution: none added. Result: not affected.

Result: no security finding. The change narrows staff rights and adds no attack surface.
