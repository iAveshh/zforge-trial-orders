# End to end check: issue-226 (PR 233)

The app ran at http://127.0.0.1:3000. Requests used the review account's Cookie header from the app log. Requests were sent with `review http`, one `review burst`, and one `review screenshot`.

## Criterion by criterion

- **AC1 (add with optional cold; missing means not cold): pass.** `POST /api/products` with `cold: true` answered 201 with `cold: true`. The same request without `cold` answered 201 with `cold: false`.
- **AC2 (refuse any other cold value): pass.** `POST /api/products` with `cold: null` and with `cold: "yes"` each answered 400 `invalid_input`, "Cold must be true or false".
- **AC3 (list returns cold): pass.** `GET /api/products` answered 200. Each product has `cold`.
- **AC4 (scan returns cold): pass.** `POST /api/products/scan` for barcode 9780306406157 answered 200 with `cold: true`.
- **AC5 (Cold beside the name of cold products only): pass.** `GET /products` HTML shows `Review tofu Cold Low stock` for the cold product and `Review plain` with no mark for the other. Screenshot `review-e2e-1.png` shows the sign-in page, so it is not used as proof.
- **AC6 (existing products not cold after migration): not run live.** Checked by `test/product-cold-migration.test.ts`, which passed.
- **AC7 (pickers read the word on their hand scanners): not run.** The scanners are outside this repository.

## Load

- Burst of 20 concurrent adds of one new code: 1 × 201, 19 × 409, no 5xx. Ready URL slowest 60 ms during the burst.
