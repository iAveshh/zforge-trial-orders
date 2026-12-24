# Security review

Scan performed: yes. Read by hand from `git diff origin/main...HEAD` (source, migration, docs and tests). `/security-review` was not called.

- Injection: all new SQL (`src/products/store.ts`, `src/orders/store.ts`, `src/returns/store.ts`, `src/web/overview.ts`, `db/migrations/009_product_stock.sql`) passes values as bound parameters. The only interpolated values are fixed literals (`'main'`, the constraint name). Result: no injection path found.
- Authorization and authentication: the two new endpoints (`GET` and `POST /api/products/:id/stock`) are registered in the same route table as the other product endpoints and follow the same origin and body checks; the docs table lists `foreign_origin` and `too_large` for the new `POST`. The change adds no new auth surface and does not weaken existing checks. Result: consistent with the existing API.
- Input validation: `warehouseId` is bounded to `1..MAX_ID` and `quantity` to `0..1,000,000` by `readWhole`; the product id is checked before any query. Result: out-of-range input is refused with 400 or 404, never reaching the database as an overflow.
- Secrets in code or logs: no secrets, tokens or environment values in the diff. The evidence files contain no credentials. Result: none found.
- Dependency changes: `package.json` and lock files are not in the diff. Result: no new dependencies.
- Unsafe deserialization and command execution: none added. Result: none found.
- Concurrency and integrity (shipment path): the conditional `UPDATE ... AND quantity >= $2` keeps stock non-negative under the shipment race; the count upsert is a single statement; the race tests cover both commit orders. Result: no oversell path found in the code; the documented absolute-count overwrite is a stated behaviour, not a defect.
- Migration safety: the migration refuses to run unless exactly one Main warehouse exists and checks the stock totals before committing. Result: no silent stock loss on forward migration.

Open: none for security. The rollback SQL in the spec drops stock held outside Main; this is an accepted, documented data-loss risk of a rollback, not a security defect.
