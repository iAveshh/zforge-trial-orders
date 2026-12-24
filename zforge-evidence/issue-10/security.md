# Security review: issue-10 (sort the order list)

scan performed

The `/security-review` skill was denied in this run, so the scan is a manual read of the change against `origin/main` at HEAD `6851451`. Since the verify commit `60c4fd8`, only `d111279` changes `src` or `test`, and it adds a test assertion without changing any source file; `6851451` changes only `cost.json` and `network.json`.

Examined: the src and test files of the change, and the evidence files the workflow added.

| Item | What was examined | Result |
| --- | --- | --- |
| Injection (SQL) | `listLinesOf` is parameterised (`ANY($1::int[])`); the ids come from the database. The `sort` value is never placed in SQL. | none found |
| Injection (HTML) | The `sort` value is only compared to a fixed list. The page writes only the order summary fields and `formatCents` output through the existing `html` template. | none found |
| Authorization and authentication | No change to who may read `/orders` or `/api/orders`; the routes' access is as before. The query parameter is read only by the HTML list route. | no change |
| Secrets in code or logs | No secret, token or environment value in the diff. No new logging. | none found |
| Dependency changes | No `package.json` or lockfile change in the diff. | none |
| Unsafe deserialisation or command execution | None added. The query string is read with `URLSearchParams`; nothing is parsed as code or run as a command. | none found |
| Denial of service | The list now loads the lines of every listed order in one query. There is no paging, as before; this is a performance risk recorded in the spec, not a security defect. | noted, accepted |

No security finding.
