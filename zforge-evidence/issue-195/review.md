# Review of issue-195

Reviewed the diff of `src` and `test` against `origin/main`, the spec and the plan. `bash scripts/test.sh` and `npm run build` passed on the present code in this run.

## Spec compliance

- AC1 met: `?sort=city` orders by `lower(city), name, id`; tested in the store and on the page.
- AC2 met: same city in different letter case is listed by name; tested.
- AC3 met: City column after Address, linked title, city per row; tested, with the header order in `test/customer-page.test.ts`.
- AC4 met: the name order stays `name, id`; tested.
- AC5 met: empty, `name`, `CITY`, unknown and repeated `sort` give the name order with 200; tested.
- AC6 met: the API handler is unchanged; order and keys tested, also with `?sort=city`.

## Correctness and quality

- The other callers of `listCustomers` (API, new-order page, seed) pass no sort and keep the name order.
- The ticket's "from A to Z and then by name" is matched.
- The header test now strips markup before comparing titles, so it still checks the same list plus City.
- No unrelated changes, no dead code. README and `docs/api.md` need no change: the API is unchanged.

## Findings

No finding needs a code change.

## Observations (not defects)

- The `city` class on the City cell has no style; it marks the cell for the test, as the plan says.
- The table is one column wider and the city shows in both Address and City, as the spec's risks say.
