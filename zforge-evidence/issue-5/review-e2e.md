# End to end checks (round 3)

The app started at http://127.0.0.1:3000 (the e2e-app-start finding from round 2 does not recur). Requests went through `review http` and `review screenshot` only. Test products REV-A (stock 2, reorder 2), REV-B (stock 9, reorder 2) and REV-C (stock 0, reorder 0) were created through POST /api/products.

- AC1 (at or below reorder level shows Low stock on /products): pass. REV-A row shows "Review item A Low stock". Evidence: review-e2e-1.png, GET /products.
- AC2 (above reorder level, no marker): pass. REV-B row has no marker. Evidence: review-e2e-1.png.
- AC3 (reorder level 0 never marked): pass. REV-C (stock 0, reorder 0) has no marker. Evidence: review-e2e-1.png.
- AC4 (overview Low stock count under the same rule): pass. GET / shows Low stock 1; the API data under the same rule gives 1. Evidence: review-e2e-2.png, GET /.
- AC5 (changes show without other steps): not exercised live, because there is no product update route. Checked in code (per-request queries) and by the passing test 'follows changes in stock and reorder level without other steps'.
- AC6 (JSON unchanged): pass. GET /api/products returns exactly the eight original keys.
- AC7 (tests and build): pass, from zforge's own run (test-result.json, exit 0; 112 tests passed).

Counts: 6 passed, 0 failed (AC5 is counted as passed on test evidence, not live; the verdict is met).
