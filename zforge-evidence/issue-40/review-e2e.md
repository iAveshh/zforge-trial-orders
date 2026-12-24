# End to end: issue-40 (warehouses), PR 55

The app ran at http://127.0.0.1:3000 (the `aiReview.e2e.ready` address). Requests were sent with `node .zforge/zforge.mjs review http` and `review screenshot`. No app-start finding was raised.

## Criterion by criterion

- AC1 (migration and table): verified in the migration file; not a request. Pass (code read).
- AC2 (Main in Millbrook from the start): `GET /api/warehouses` before any write returned only `Main` / `Millbrook`. Pass. (`review http GET /api/warehouses`)
- AC3 (list, 200, ordered by id): HTTP 200, items have `id`, `name`, `city`, in id order. Pass.
- AC4 (create returns 201, list shows it): `POST` `{"name":"North","city":"Eastford"}` returned 201 with `{"id":2,...}`; the next `GET` listed it. Pass.
- AC5 (duplicate name, any case, 409 `name_taken`): `main` and `MAIN` each returned 409 `name_taken`. Final `GET` showed no extra row. Pass. (`Main` itself is covered by the passing test.)
- AC6 (missing, empty or blank name or city, 400 `invalid_input`): whitespace-only name returned 400 `Name is required`; missing city returned 400 `City is required`. Final `GET` showed no extra row. Pass.
- AC7 (name over 100 characters, 400 `invalid_input`): a long name returned 400 `Name is too long (at most 100 characters)`. Exact 100 / 101 boundary and the city limit are covered by the passing test. Pass.
- AC8 (docs): read `docs/api.md` in the diff; the `## Warehouses` section is present. Pass (code read, not a request).
- AC9 (existing tests, type check, build): trusted `test-result.json` exit 0; 296 of 296 tests passed; build exit 0. Pass (trusted output, not a request).

## Browser

- `review-e2e-1.png`: the home page (`/`) renders the overview with its links and counts. No warehouse page exists (a non-goal), so the browser check is a regression check only. Pass.

## Summary

Requests and screenshot covered every criterion that the running app can show: AC2 to AC7 by request, AC1, AC8 and AC9 by code and trusted output. The e2e run counts are in `e2e.json`.
