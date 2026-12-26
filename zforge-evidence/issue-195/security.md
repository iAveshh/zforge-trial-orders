# Security review of issue-195

Scan performed: the diff of `src` and `test` against `origin/main` was read, with the request handling in `src/app.ts` and `src/accounts/access.ts`.

| Item | Result |
| --- | --- |
| SQL injection | None found. `sort` is reduced to the type `name` or `city`; the `ORDER BY` text comes from a fixed map in `src/customers/store.ts`, never from the request. |
| Cross-site scripting | None found. The city goes through the `html` template and is escaped; a test stores markup as a city and checks the escaped output. The title link is a constant. |
| Authentication and authorization | No change. `GET /customers` still needs a session and is not marked `customerAllowed`, so a customer account gets 403. The query string plays no part in that check. |
| Data exposure | The City column shows a value the Address cell already showed to the same viewers. The API is unchanged. |
| Secrets in code or logs | None added. No new logging. |
| Dependencies | No change to dependencies, no migration. |
| Deserialization and command execution | None added. |
| Availability | Ordering by `lower(city)` has no index; the list was already read in full and sorted, so no new exposure of note. |
