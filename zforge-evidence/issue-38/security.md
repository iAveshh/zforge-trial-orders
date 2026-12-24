# Security review of issue-38 (agreed price on the invoice)

Scan performed: manual read of `git diff origin/main...HEAD` by the verify stage. `/security-review` was not called.

Examined:

- Injection: the new columns are written in the existing parameterised `addLine` INSERT (`$1`..`$3` placeholders; the agreed flag and normal price come from SQL expressions on `price_lists`/`products`, no string concatenation). The invoice service reads the new keys through `flag` and `whole`, which reject non-booleans and non-integers. The label text goes through `escape()` in `render.py` and through the `html` template tag in `pages.ts`. Result: no injection introduced.
- Authorization and authentication: no route, guard or session code changed. The new fields are read from the same order rows that the existing authorised pages already read. Result: no change in access.
- Secrets in code or logs: no secret, token or environment value in the diff. The invoice-service test helper (`test/helpers/invoice-service.ts`) uses a local ephemeral port. Result: none found.
- Dependency changes: no `package.json`, lockfile or Python requirements change in the diff. Result: none.
- Unsafe deserialization or command execution: no new `eval`, `pickle`, shell call or dynamic code. JSON parsing is the existing path. Result: none.
- Input bounds: `normal_price_cents` must be a whole number, zero or more; a boolean is refused. Result: as specified.
- Data exposure: the invoice page and printable invoice show the normal price only on agreed lines, as specified. Result: no unintended data shown.

Findings: none. No change needed.
