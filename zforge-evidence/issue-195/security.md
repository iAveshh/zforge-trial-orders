# Security review of issue-195

Scan performed: the diff of `src` and `test` against `main`, after the merge of issue-196, was read.

| Item | Result |
| --- | --- |
| SQL injection | None found. `sort` is reduced to the type `name` or `city`; the `ORDER BY` text comes from a fixed map in `src/customers/store.ts`, never from the request. |
| Cross-site scripting | None found. The city goes through the `html` template and is escaped; a test stores markup as a city and checks the escaped output. The title link is a constant. |
| Authentication and authorization | No change by this diff: it adds no route and no access flag. The query string plays no part in access checks. |
| Data exposure | The City column shows a value the Address cell already showed to the same viewers. The API is unchanged. |
| Secrets in code or logs | None added. No new logging. |
| Dependencies | No change to dependencies, no migration. |
| Deserialization and command execution | None added. |
| Availability | Ordering by `lower(city)` has no index; the list was already read in full and sorted, so no new exposure of note. |
