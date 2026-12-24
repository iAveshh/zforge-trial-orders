# Review: import price list prices from CSV (issue-37)

Reviewed in the verify stage: `git diff origin/main...HEAD` (src/price-lists/import.ts, routes.ts, store.ts; docs/api.md; test/price-lists*.test.ts) against zforge-evidence/issue-37/spec.md. The diff was read directly; /code-review and /simplify were not run.

## Spec compliance

- AC1 (single line sets price, `{ "imported": 1 }`): test/price-lists.test.ts "sets the price of a product from the file and answers the count". Met.
- AC2 (unknown code or bad price gives 400 with `Line n:`, nothing saved): test/price-lists.test.ts "refuses an unknown code on line 3, names the line and saves nothing"; test/price-lists-import.test.ts price cases. Met.
- AC3 (products not in the file keep their price): test/price-lists.test.ts "keeps the price of a product that is not in the file". Met.
- AC4 (bad header, wrong field count, unclosed quote, empty line, duplicate code: 400 with line number, nothing saved): it.each block in test/price-lists.test.ts. Met.
- AC5 (unknown list 404 `not_found`; missing `csv` 400 `invalid_input`): test/price-lists.test.ts "answers not_found for an unknown list before reading the file" and the no-csv / not-text cases. Met.
- AC6 (docs section, error table rows for `invalid_input`, `too_large`, `foreign_origin`, `not_found`, `internal_error`): docs/api.md updated for the route and all five rows. Met.
- AC7 (quoted code with comma; doubled quote): "reads a quoted code with a comma in it" and "reads a doubled quote inside a quoted code as one quote". Met.
- AC8 (header only gives `{ "imported": 0 }`, no price change): "answers 200 and changes no price for a header only". Met.

Check order (origin, body size, list id, file) matches the design: origin and body are handled in src/app.ts for every POST; the route calls `requirePriceList` before `readImportCsv`.

## Correctness

- All checks run before the first write. The writes share one `inTransaction` client and use the same upsert SQL as `setPrice` (`PRICE_UPSERT_SQL`).
- Product lookup is one parameterised query (`= ANY($1::text[])`), so codes from the file are never concatenated into SQL.
- Error reporting picks the lowest-numbered bad line, so the message does not depend on check order.
- Quoted-code parsing handles `""` escapes, rejects a quote that is not followed by a comma, and rejects a quote in an unquoted code or in the price.
- Test suite and build passed (zforge-evidence/issue-37/test-result.json: exit 0).
- No defect found that breaks an acceptance criterion.

## Code quality

- No dead code in the diff. `isForeignKeyViolation`, `checkId` and `PRICE_UPSERT_SQL` are exported for reuse by the import module, which is intended.
- Nit (open, not fixed): `requirePriceList` runs in the route and again inside `importPrices`, so an import makes one extra query. Harmless; it could be removed in a later cleanup.
- Nit (open, not fixed): a line of spaces only is reported as `empty line`, where spec.md says it is refused through its empty code. It is still a bad line with the correct number, so AC4 holds.
- The price regex in src/price-lists/import.ts (`^(\d{1,8})(?:\.(\d{1,2}))?$`) matches spec.md; no finding.
- Extra, not in the spec: a NUL character in a code is refused with its own reason. Harmless.

## Result

Pre-deploy concern (reviewer subagent answered STOP; the checkpoint is not recorded, so the deploy should wait). The PR comment could not be posted because the network refused the GitHub call, so the concern is recorded here. Reasons given: (1) the pre-deploy verdict is not yet recorded, which is the step that was blocked by this STOP; (2) the evidence files are uncommitted, which the workflow handles after the run; (3) imported prices overwrite existing prices with no history, so reverting the commit does not restore them. Reason 3 is accepted in spec.md (no migration, rollback by revert) and should be written in the deploy notes. No code defect was found for reasons 1 to 3.

Verdict: no blocking findings in the code. Two nits are open and listed above; nothing was changed in this stage, so no commit or push was needed.
