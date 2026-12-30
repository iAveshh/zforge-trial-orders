# Security review of issue-226

Scan performed: yes. I read the change by hand: the full diff against origin/main (`git diff --stat origin/main HEAD`, no path filter) and the files in `zforge-work/changed-files.txt`.

Files changed by the code: `db/migrations/026_product_cold.sql`, `src/products/store.ts`, `src/products/routes.ts`, `docs/api.md`, `test/low-stock.test.ts`, `test/product-cold.test.ts`, `test/product-cold-migration.test.ts`. The other files in the diff are zforge evidence under `zforge-evidence/issue-226/`.

- Injection: the new `cold` value goes into the INSERT as a bound parameter (`$8`). The column list is a constant. Result: no injection path.
- Input validation: `readCold` accepts only a JSON boolean or a missing value, and refuses anything else with `invalid_input`. Result: no unexpected values reach the database.
- Authorization and authentication: no route, role or session check changed. `POST /api/products` keeps its existing admin rule. Result: unchanged.
- Secrets in code or logs: no secrets, tokens or environment values added. No new log lines. Result: none.
- Dependency changes: none. `package.json`, the lockfile, `.github/`, `.claude/`, `.zforge/` and `zforge.yaml` do not appear in the full diff stat. Result: none.
- Unsafe deserialization or command execution: none added. Result: none.
- Output escaping: the "Cold" text is a constant in the page template, next to the already escaped product name. Result: no new unescaped output.
- Migration: adds one column, `NOT NULL DEFAULT false`. It does not drop or rewrite data. Result: low risk.

No findings.
