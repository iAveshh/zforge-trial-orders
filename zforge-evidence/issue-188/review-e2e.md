# End to end

The app did not start this round, so nothing was exercised on it: no request was sent and no screenshot was taken. `zforge-work/e2e/app.log` shows the start ended with `TypeError: Invalid URL` (input `undefined`) in an inline Node script, before any application code ran.

Each criterion was checked by reading the code and the tests in `test/products-count.test.ts`. zforge's own test run passed (exit code 0; that file: 7 tests passed).

| Criterion | End to end | Checked instead by |
| --- | --- | --- |
| 1 | not exercised | test "says the number with no search (AC1)" |
| 2 | not exercised | test "says how many were found, with those rows in the table (AC2)" |
| 3 | not exercised | test "says 0 of the total when nothing matches (AC3)" |
| 4 | not exercised | test "says 0 products, then uses the singular for one (AC4, AC5)" |
| 5 | not exercised | test "says 0 products, then uses the singular for one (AC4, AC5)" |
| 6 | not exercised | test "treats an empty q or spaces only as no search (AC6)" |
| 7 | not exercised | test "leaves the overview and the API unchanged (AC7)" |
