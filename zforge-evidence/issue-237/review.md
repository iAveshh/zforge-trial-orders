# Review of the city filter for warehouses

## Result

The change does what the spec asks. One test gap was found and fixed; the code is unchanged.

## What was checked

- Spec compliance:
  - AC1 (only the warehouses of the city, same fields and order): covered by the test "lists only the warehouses of the city asked for".
  - AC2 (letter case and spaces ignored): covered by the test "ignores letter case and spaces around the city".
  - AC3 (no warehouse gives 200 and an empty list): covered by the test "answers an empty list for a partial or unknown city".
  - AC4 (without `city` unchanged): the route calls the same `listWarehouses` as before; the existing tests of the whole list still pass.
  - AC5 (drivers read the list on tablets): not a code check. A person must confirm it, as the spec says.
  - AC6 (blank `city` gives the full list): covered by the test "gives the full list for a blank city".
- Correctness: the match uses a bound parameter with `lower(btrim(...))`, so `%` and `_` are plain characters. The order stays by id.
- Edge cases: the route trims the text and the store trims both sides, so an untrimmed stored city still matches.
- Code quality: no dead code. The change touches the route, the store, `docs/api.md` and one new test file, which matches `zforge-work/changed-files.txt`.
- Documentation: `docs/api.md` describes the new parameter and the blank case.

## Findings

1. Test "treats % and _ as plain characters" (test/warehouses-city.test.ts): the `_` check could not fail if the match became a pattern match, because no warehouse has a one-character city. Resolved: added `?city=Millbro_k` and `?city=Mill%` cases, both expecting an empty list. Committed in 4f93816 and pushed to the PR branch. Tests pass after the change.

## Open

None.

## Test evidence used

The test run after the fix shows 2016 tests passed in 155 files. The build passed on the recorded run. Zforge runs the tests again on the final code after this run.
