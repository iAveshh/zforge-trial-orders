# Security review: warehouse city and phone update

Scan performed. I read the full diff against the base branch and checked each item below.

- Injection: scan performed. The one new SQL statement passes id, city and phone as parameters. The id comes from the route, which already refuses anything that is not a positive whole number. No shell, eval or template is used. Result: no issue.
- Who may call it (admin only): scan performed. The handler refuses any account that is not an admin with 403 not_allowed. The route is not open to customers, so the access rule refuses them too. Tests cover staff and customer accounts. Result: no issue.
- Sign-in required: scan performed. The route needs a live session, as every other route does. A request without one gets 401 sign_in_required. Result: no issue.
- Cross-site requests: scan performed. The origin check now covers PUT, so a PUT from another site is refused with 403 foreign_origin before anything else runs. The session cookie is SameSite=Lax. Residual risk: a request from a sibling site on the same domain is not stopped by SameSite, and the origin check is the main guard there. This is stated in the spec and is the same for POST. Result: no new issue; the residual risk is known and accepted in the spec.
- Secrets in code or logs: scan performed. No secret, token or password is added. The new code writes no log line. The answer holds only id, name, city, phone and opening hours, the same fields the read returns. The test file uses a fixed test password, not a real one. Result: no issue.
- Dependencies: scan performed. No package file changed. Result: no issue.
- Unsafe deserialization or command execution: scan performed. The request body is parsed by the existing JSON reader, which the other routes also use. Nothing is executed. Result: no issue.
- Data changed: scan performed. Any admin can change the city and phone of any warehouse. The phone is a business contact number, not personal data. The spec accepts this. Result: no issue.
