# End to end: keep the opening hours of a warehouse (issue-236)

The app ran at http://127.0.0.1:3000 and answered. I sent every request with the admin review session.

## Criteria

- **AC1, pass.** `POST /api/warehouses` with no hours: 201, `"hours":""`.
- **AC2, pass.** `POST /api/warehouses` with `"Mon-Fri 7:00-16:00"`: 201, returned and listed.
- **AC3, pass.** A 61-character hours: 400 `invalid_input` ("too long"). Hours of the number 5: 400 `invalid_input` ("must be text"). Neither warehouse was added.
- **AC4, pass.** `GET /api/warehouses` and `GET /api/warehouses/1`, `/2`, `/3`: every answer holds `hours`.
- **AC5, pass.** `GET /warehouses/3` (signed in): `Opening hours: Mon-Fri 7:00-16:00` sits between the piece count and the table.
- **AC6, pass.** Main, which migration 007 seeded before migration 032 added the column, shows `""`.
- **AC7, pass.** `GET /warehouses/2` (signed in): `Opening hours: not given`.
- **AC8, pass (by reading).** `docs/api.md` names `hours` at lines 143, 145 and 188. No app request applies.
- **Load, pass.** A burst of 20 concurrent adds with one name: 1 x 201, 19 x 409, no 5xx. The ready URL stayed under 60 ms during the burst.

## Screenshots

`review-e2e-1.png` (`/warehouses/3`) and `review-e2e-2.png` (`/warehouses/2`) show the sign-in page: the browser has no session. I did not use them as evidence. AC5 and AC7 were checked with the signed-in HTML above.
