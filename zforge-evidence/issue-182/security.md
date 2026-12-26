# Security review of issue-182

Scan performed: manual reading of the diff against the default branch, with the request handling it relies on (`src/app.ts`, the HTML template helper and the session cookie).

| Item | Examined | Result |
|---|---|---|
| Injection (SQL) | The new `DELETE` in `removeLine` | Parameterised; both values are validated whole numbers. No finding. |
| Injection (HTML) | The new Remove form | Built with the escaping `html` template; its values are numeric ids from the database. No finding. |
| Authentication | Both new routes | Neither is an open route, so a live session is required. No finding. |
| Authorization | Customer accounts; lines of other orders | Neither route is `customerAllowed`, so a customer gets 403 (tested for the API call and the form). The delete is scoped to the order in the path. Staff and admins may act on any draft, as with adding a line. No finding. |
| Cross-site requests | The new POST form | The foreign `Origin` check covers every POST, and the session cookie is `SameSite=Lax`. No finding. |
| State and races | Removal against placing | The order row is locked and the status is checked inside the same transaction. No finding. |
| Secrets in code or logs | The whole diff | None added, and no new logging. No finding. |
| Dependencies | Changed files | No package or lock file changed; no migration. No finding. |
| Deserialization and command execution | The whole diff | None added; the body is read by the existing readers. No finding. |
