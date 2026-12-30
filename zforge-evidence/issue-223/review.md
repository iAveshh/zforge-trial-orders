# Review: storage place of a product

Verdict: no defects found in the change against the spec and the plan.

## Spec compliance

- AC1 (optional place, at most 20 characters, stored): `test/product-place.test.ts`, "accepts a place and answers it", "trims the place", "accepts a place of exactly 20 characters". Met.
- AC2 (missing place stores empty text): "stores the empty text when no place is given". Met.
- AC3 (every product answer has place): "lists the place of each product and answers it on add and on scan". Met.
- AC4 (page and API ordered by place, then code): API order is tested in "lists by place, then by code, with the unplaced products last" and "keeps the same order in the search answer". The page uses the same `listProducts` query (`src/products/routes.ts`), so it gets the same order. The page test checks the Place column, not the row order. Met.
- AC5 (unplaced products last): same ordering test. Met.
- AC6 (21 characters refused with invalid_input, nothing added): "refuses a place of 21 characters with invalid_input and adds nothing". Met.

## Correctness and quality

- The ordering uses `place = ''` first, then `place COLLATE "C"`, then `code`. This matches the spec.
- The new value goes into SQL as a bound parameter. The `ORDER BY` text is a constant, not user input.
- `Product` now omits `place` from `NewProduct` and adds it back as a required string. Existing callers compile unchanged.
- The page prints `product.place` through the same HTML template as other fields, so it is escaped like them.
- No dead code and no unrelated changes. One existing test (`test/low-stock.test.ts`) gets `place` added to its expected key list, which is the intended contract change.

## Open points (not defects in the change)

- The run prompt says the next free migration number is 026, but the working tree has `db/migrations/020`–`024` and no `025`. This change uses `024`, which does not collide in the working tree. I could not check the default branch (a git command was denied in this run). Before merge, confirm 024 is still free on the default branch; if not, renumber the file.
- The `Place` column on the page is read-only, as the spec asks. The add form has no place input.

## Findings resolved in code

None. No changes were made in this stage.
