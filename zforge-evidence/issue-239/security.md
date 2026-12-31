# Security review

Scan performed. Read the diff against the main branch by hand.

- **Injection:** the update is one SQL statement with the id, city and phone passed as parameters, not joined into the text. Scan: no issue.
- **Authorization and authentication:** the route is closed to customer accounts by the access rule and refuses staff accounts in the handler, so only an admin changes a warehouse. The session check runs for every route, as before. Scan: no issue.
- **Cross-site requests:** the origin check now covers `PUT` as well as `POST`, so a request from another site is refused with 403 before anything else. The session cookie is `SameSite=Lax` (checked in `src/accounts/cookie.ts`), a second guard. Scan: no issue.
- **Input:** city and phone are read with the same text rules as the create call (type, length, required or optional). The body is parsed as JSON, and an oversized body is refused with 413. Scan: no issue.
- **Secrets in code or logs:** no secret, token or password is added, logged or returned. The answer has four fields: id, name, city and phone. Scan: no issue.
- **Dependencies:** no change to the dependency files in the diff. Scan: no issue.
- **Unsafe deserialization or command execution:** none added. Scan: no issue.
- **Data exposure:** the phone is a business contact number, as the create call already stores it, and any admin can read it in the same way. Scan: no issue.

Result: no finding. Nothing needs a fix before a human review.
