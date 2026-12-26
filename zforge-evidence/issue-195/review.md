# Review of issue-195

Reviewed the diff of `src` and `test` against `main`, after the merge of the changes of issue-196, with the spec, the plan and the spec of issue-196. `bash scripts/test.sh` and `npm run build` passed on the present code in this run.

## Spec compliance

- AC1 met: `?sort=city` orders by `lower(city), name, id`; tested in the store and on the page.
- AC2 met: same city in different letter case is listed by name; tested.
- AC3 met: City column after Address, linked title, city per row; tested, with the header order in `test/customer-page.test.ts`.
- AC4 met: the name order stays `name, id`; tested.
- AC5 met: empty, `name`, `CITY`, unknown and repeated `sort` give the name order with 200; tested.
- AC6 met: the API handler is unchanged; order and keys tested, also with `?sort=city`.

## Correctness and quality

- The other callers of `listCustomers` pass no sort and keep the name order.
- The header test strips markup before comparing titles, so it checks the same list plus City.
- No unrelated changes and no dead code.
- One difference from the plan, from the merge: the header test reads the titles of the first table only, not of the whole page, so the country table of issue-196 is not counted.

## Clashes with issue-196

- The country counts are computed from the list that is now possibly sorted by city. `countByCountry` in `src/customers/countries.ts` takes the spelling from the lowest id and sorts by count and name, so the order of its input does not change the result.
- The merged page keeps both: the City column in the list, then the "Customers per country" table, then the form. The new cell has the classes `name city`, so the row pattern of the country tests does not match it.
- "The customers table stays as it is" in the spec of issue-196 limits that change only; the City column is what this spec asks for.

## Findings

No finding needs a code change.

## Observations (not defects)

- The `city` class on the City cell has no style; it marks the cell for the test, as the plan says.
- The table is one column wider and the city shows in both Address and City, as the spec's risks say.
- No single test combines `?sort=city` with the country counts; the counts do not depend on the list order by construction.
