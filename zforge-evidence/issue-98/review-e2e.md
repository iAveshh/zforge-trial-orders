# End to end, issue-98 (pull request 115)

The app ran at http://127.0.0.1:3000 (health check ready). All requests were sent with `node .zforge/zforge.mjs review http`, using the Cookie headers in `zforge-work/e2e/app.log`. No screenshots were taken; the HTML answers were read directly.

## Criterion 1: API accepts phone, email, web
- POST /api/orders, staff, `source` email: 201, `"source":"email"`. **pass**

## Criterion 2: absent source means phone
- POST /api/orders, staff, no `source`: 201, `"source":"phone"`. **pass**
- `source` null: covered by test 'is phone when the API call leaves it out or sends null' (passed), not repeated live. Not counted.

## Criterion 3: other values refused
- POST /api/orders, `source` "Phone": 400 `invalid_input`, "Source must be one of phone, email, web". **pass**
- POST /api/orders, `source` "fax": 400 `invalid_input`, same message. **pass**
- Empty string, number and boolean: covered by test 'refuses %s as a source' (passed), not repeated live.

## Criterion 4: form select and form post
- GET /orders/new, staff: `<select name="source">` with phone selected, email, web. **pass**
- POST /orders, urlencoded `customerId=1&note=review&source=web`: 303 to /orders/3; listed with `source` web. **pass**
- POST /orders, same with `source=fax`: 400 error page, `data-code="invalid_input"`, no order created. **pass**

## Criterion 5: source on the answers
- GET /api/orders, staff: each order carries `source` (orders 1 email, 2 phone, 3 web). **pass**
- GET /api/orders, customer: each own order carries `source`. **pass**
- The create answers carry `source` (201 bodies above). **pass**
- GET /api/orders/:id is not checked: it is not in the app by the owner's decision (f-1 dismissed, f-3 Option B).

## Criterion 6: order page shows the source
- GET /orders/1, staff: `<dt>Source</dt><dd>email</dd>`. **pass**
- GET /orders/1, customer review-customer (owner of order 1): `<dt>Source</dt><dd>email</dd>`. **pass**

## Criterion 7: existing orders read phone
- Not exercised live (the review database is new). Covered by test 'gives an existing order the source phone' (passed in `test-output.txt`). **pass by test**

Totals: 11 live checks passed, 0 failed.
