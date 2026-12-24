# Report the database and the invoice service on the health page (issue-11)

## Why
`GET /health` always answered ok, so an operator could not see from it that the database or the invoice service was down. The health page should report each part and answer 503 when one is down.

## What changed
Planned: `GET /health` in `src/app.ts` checks the database with a `SELECT 1` and the invoice service with its `GET /health`, each with a 2 second limit. The database query carries its own `query_timeout` of 2000 ms, so a hung query gives its pool connection back; the pool is unchanged. It returns `database` and `invoiceService` per part, `status` as ok only when both are ok, and HTTP 503 when one is down. Tests cover both parts up, each part down, a hanging invoice service and a database query that never finishes. Two existing tests change with it: the catalogue `health` test starts the invoice service, and the shutdown test expects the exact down answer. `docs/api.md` is updated to match.

## How verified
Not built yet. The plan is to run `bash scripts/test.sh` and `npm run build`, including the new health tests, and to check the acceptance cases on a running app.

## Risk and rollback
Each health call runs one query and one HTTP request. A hung database query fails with `Query read timeout` after its 2 second `query_timeout`, so the health answer stops waiting for it; how the pool reclaims that connection is pg-pool's behaviour and is not checked here. The probe frequency is the operator's control. Rollback: revert the commit on the PR branch; no schema, data or configuration change.

## Out of scope
Alerts, notifications, dashboards, and any change to the invoice service's own `/health`.
