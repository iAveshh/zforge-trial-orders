# End to end review: warehouse city and phone over the API

The app ran at http://127.0.0.1:3000. I sent requests with the review sign-ins for each role. No browser screenshot was taken: every criterion is an API call, so no page check was needed.

## Criteria

1. **Admin change, pass.** `PUT /api/warehouses/1` with city and phone answers 200 with the warehouse. `GET /api/warehouses/1` returns the same fields.
2. **Rules, pass.** `PUT` without a city answers 400 `invalid_input`. Refused-case rules are covered by the passing test 'refuses a missing, empty or blank city with 400 invalid_input and changes no row'. Live check and test both recorded.
3. **Name ignored, pass.** `PUT` with `name: "Other"` answers 200 with name `Main`.
4. **Staff and customer refused, pass.** `PUT /api/warehouses/1` with a staff session and with a customer session each answer 403 `not_allowed`. A later admin read shows the last admin write, so nothing changed.
5. **Unknown id, pass.** `PUT /api/warehouses/999999` answers 404 `not_found`.

## Load

- Burst: 20 concurrent admin `PUT`s to warehouse 1. All answered 200. Slowest 150 ms. The ready URL answered in under 60 ms during the burst.

## Not exercised

- The origin refusal from a real browser was not tried live. The passing test 'refuses a PUT from another site with 403 foreign_origin and changes no row' covers it.
