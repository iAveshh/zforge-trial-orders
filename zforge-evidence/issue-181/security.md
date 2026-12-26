# Security review of issue-181

Scan performed: manual reading of the diff against the base branch.

| Item | Examined | Result |
|---|---|---|
| SQL injection | the `UPDATE orders SET note` statement in `changeNote` | parameterised; no finding |
| Cross-site scripting | the note in the textarea and in the read-only entry | escaped by the `html` template; a test sends a closing textarea tag; no finding |
| Authorization | both new routes built by `action` | not `customerAllowed`, so customers get 403, also for their own draft (tested); admin and staff allowed as specified; no finding |
| Authentication and origin | POST handling of the new routes | registered like the other order actions, so sign-in and foreign-origin checks apply; no new open route |
| Input validation | `readNoteChange` | text required, length limit 500, NUL refused; body size limit applies as for other POSTs |
| Concurrency | change against placing or cancelling | order row locked in one transaction; no finding |
| Secrets in code or logs | all changed files | none added; the note is not logged by the new code; test passwords are throwaway test values |
| Dependency changes | changed file list | none |
| Deserialization and command execution | new code | none |

No findings.
