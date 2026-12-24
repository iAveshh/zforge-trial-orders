# Security review: issue-10 (sort the order list)

scan performed

The `/security-review` command is not used (zforge's runs refuse it). The scan is a manual read of the change against `origin/main` at the current HEAD `3776171`: `src/orders/pages.ts`, `src/orders/routes.ts`, `src/orders/sort.ts` (new), `src/orders/store.ts`, and the tests in `test/orders.test.ts` and `test/sort.test.ts`.

| Item | What was examined | Result |
| --- | --- | --- |
| Injection (SQL) | `listLinesOf` is parameterised (`ANY($1::int[])`); the ids come from the database. The `sort` value is never placed in SQL. | none found |
| Injection (HTML) | The `sort` value is only compared to a fixed list (`parseSort`). The page writes only order summary fields and `formatCents` output through the existing `html` template. | none found |
| Authorization and authentication | No change to who may read `/orders` or `/api/orders`; route access is as before. The query parameter is read only by the HTML list route. | no change |
| Secrets in code or logs | No secret, token or environment value in the diff. No new logging. | none found |
| Dependency changes | No `package.json` or lockfile change in the diff. | none |
| Unsafe deserialisation or command execution | None added. The query string is read with `URLSearchParams`; nothing is parsed as code or run as a command. | none found |
| Denial of service | The list now loads the lines of every listed order in one query. There is still no paging, as before. This is a performance risk recorded in the spec, not a security defect. | noted, accepted |

No security finding.
