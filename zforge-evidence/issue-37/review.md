# Review: import price list prices from CSV (issue-37)

Reviewed: `git diff origin/main...HEAD` (src/price-lists/import.ts, routes.ts, store.ts; docs/api.md; test/price-lists*.test.ts) against spec.md.

## Spec compliance

- AC1 (single line sets price, `{ "imported": 1 }`): test/price-lists.test.ts "sets the price of a product from the file and answers the count". Met.
- AC2 (unknown code or bad price gives 400 with `Line n:`, nothing saved): "refuses an unknown code on line 3..." and test/price-lists-store.test.ts (wrong price, `Line 3: wrong price`). Range limits in test/price-lists-import.test.ts. Met.
- AC3 (products not in the file keep their price): "keeps the price of a product that is not in the file". Met.
- AC4 (bad header, wrong field count, unclosed quote, empty line, duplicate code: 400, nothing saved): it.each block in test/price-lists.test.ts. Met.
- AC5 (unknown list 404, missing csv 400): "answers not_found for an unknown list before reading the file" and the `no csv` / `csv that is not text` cases. Met.
- AC6 (docs section and error table rows): docs/api.md updated for the route, `invalid_input`, `too_large`, `foreign_origin`, `not_found` and `internal_error`. Met.
- AC7 (quoted code with comma, doubled quote): "reads a quoted code with a comma in it" and "reads a doubled quote inside a quoted code as one quote". Met.
- AC8 (header only gives `{ "imported": 0 }`, no price change): "answers 200 and changes no price for a header only". Met.

Check order (origin, body size, list id, file) matches the design: the route calls `requirePriceList` before `readImportCsv`.

## Correctness

- All checks run before the write; the writes share one `inTransaction` client and use the same upsert SQL as `setPrice`. Product lookup is one parameterised query (`= ANY($1::text[])`).
- Error reporting picks the lowest-numbered bad line, so the message does not depend on check order.
- Quoted-code parsing handles `""` escapes, rejects a quote not followed by a comma, and rejects a quote in an unquoted code or in the price.
- No defect found that breaks an acceptance criterion.

## Code quality

- No dead code in the diff. `isForeignKeyViolation`, `checkId` and `PRICE_UPSERT_SQL` are exported for reuse, which is intended.
- Nit (open, not fixed): `requirePriceList` runs in the route and again inside `importPrices`, so an import makes one extra query. Harmless; it could be removed in a later cleanup.
- Nit (open, not fixed): a line of spaces only is reported as `empty line`, where the spec says it is refused through its empty code. It is still a bad line with the correct number, so AC4 holds.
- Nit (open, not fixed): the price regex is `^(\d+)(?:\.(\d{1,2}))?$`, while the spec gives `^\d{1,8}(\.\d{1,2})?$`. Leading zeros beyond eight digits are accepted here, but the 0..10,000,000 cents range check still applies, so no out-of-range price is stored.
- Extra: a NUL character in a code is refused with its own reason. Not in the spec; harmless.

## Result

Verdict: no blocking findings. Three nits are open and listed above.
