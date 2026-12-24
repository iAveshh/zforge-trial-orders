# Review: import prices from CSV (issue-37, PR 63)

Reviewed: `git diff origin/main...HEAD` (src/price-lists/import.ts, routes.ts, store.ts, docs/api.md, the three test files), against zforge-evidence/issue-37/spec.md and plan.md. The review was done by reading the diff; no /code-review run.

## Spec compliance

- AC1 (one product, 200 `{ imported: 1 }`, 590 cents): test "sets the price of a product from the file and answers the count". Met.
- AC2 (unknown code or bad price gives 400 with the line number, nothing saved): tests "refuses an unknown code on line 3..." and the bad-line table. Met.
- AC3 (prices not in the file keep their value): test "keeps the price of a product that is not in the file". Met.
- AC4 (bad header, wrong field count, unclosed quote, empty line, duplicate code: 400 with the line, nothing saved): table test in "price list import calls". Misplaced quote is covered by the unit tests in price-lists-import.test.ts. Met.
- AC5 (unknown list gives 404; no csv string gives 400): tests "answers not_found for an unknown list before reading the file" and "refuses no csv / a csv that is not text". Met.
- AC6 (docs/api.md section and the five error table rows name the route; test script passes): docs diff checked; `bash scripts/test.sh` exit 0. Met.
- AC7 (`"BOLT,M6",5.90` sets BOLT,M6; doubled quote is one quote): tests "reads a quoted code with a comma in it" and "reads a doubled quote inside a quoted code as one quote". Met.
- AC8 (header only gives 200 `{ imported: 0 }`, no price changed): test "answers 200 and changes no price for a header only". Met.

## Correctness

- Parser: BOM, CRLF, a single final line break and the header check follow the spec. A text of only a final break ("code,price\n\n") gives an empty line 2, which is refused as the spec says.
- Check order in the route matches the spec: origin and body size (generic), then list id (requirePriceList), then the file (readImportCsv). The 100,000-character guard runs after the list check.
- All checks run before the transaction. Writes use PRICE_UPSERT_SQL in one inTransaction call; a 23503 maps to 404 as in setPrice.
- Error line is the lowest bad line across all collected errors, as the spec requires.
- No floating point in price conversion: integer arithmetic on the split digits.

## Findings

1. nit, open: `parseLine` reports a line of spaces only as "empty line", while the spec says it is refused "through its empty code" (reason "the code is empty"). The line number and the 400 are the same, so the outcome matches; only the reason text differs. Not fixed in this run.
2. nit, open: `importPrices` calls `requirePriceList` again, after the route already called it. This is one extra query per import and no defect. Not fixed in this run.
3. nit, open (test gap): no test covers the 100,000-character guard in `readImportCsv` (a text of 100,001 characters passes the 100 KB body limit and should answer 400 invalid_input). The code path is simple, but no test pins it. Not fixed in this run.

No finding was fixed in code during this verify run, so nothing was committed here.

## Result

No blocking defect. Three open nits (1 to 3) above. Spec met on all eight acceptance criteria by the tests listed.
