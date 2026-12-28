# Review of issue-210

## Result
One serious fault was found and fixed. Nothing else is open.

## Findings
1. **The pieces column had been moved before the total. Fixed.**
   - The commit "Put the pieces beside the delivery date" made this change.
   - It broke acceptance criteria 1 (new last column) and 3 (other columns keep their order).
   - The export tests failed because of it.
   - `pieces` is the last column again. The fix is committed and pushed.
   - No new test was needed: the existing tests caught the fault.

## Checked against the spec
- AC1: the new last column adds up the quantities of the order's lines. Met.
- AC2: an order without lines shows `0`. Met.
- AC3: the other six columns and their values are unchanged. Met.
- No new query and no database change. The API documentation matches the file.
- The orders page and the JSON API are unchanged.

After the fix, the test script and the build command passed.
