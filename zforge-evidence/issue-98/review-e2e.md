# End to end review, issue-98

The app ran at http://127.0.0.1:3000 (the `aiReview.e2e.ready` address). Requests were sent with `review http` (api) using the staff and customer Cookie headers from `zforge-work/e2e/app.log`. No screenshot was taken: the criteria were checked through the API and the HTML the app returned.

Results, criterion by criterion (all pass unless marked):

- AC1, AC2, AC3 (API create):
  - POST /api/orders source "email" as staff: 201, source email (order 1). Pass.
  - POST /api/orders without source: 201, source phone (order 2). Pass.
  - POST /api/orders source null: 201, source phone (order 3). Pass.
  - POST /api/orders source "Phone": 400 invalid_input. Pass.
  - POST /api/orders source "": 400 invalid_input. Pass.
  - POST /api/orders source 1: 400 invalid_input. Pass.
  - GET /api/orders afterwards: orders 1 to 3 only. Pass.
- AC4 (form):
  - GET /orders/new as staff: select name="source", phone selected, email and web offered. Pass.
  - POST /orders form source=web: 303 to /orders/4. Pass.
  - POST /orders form source=fax: 400 with data-code invalid_input, "Source must be one of phone, email, web"; no order created. Pass.
- AC5 (API answers):
  - POST answer and GET /api/orders as staff and as the customer carry source. Pass.
  - GET /api/orders/1 answers 404 not_found. The route is not built, per decision f-3 (owner answer Option B). Not counted as a failure.
- AC6 (order page):
  - GET /orders/1 as staff: Source email. Pass.
  - GET /orders/1 as the owning customer: Source email. Pass.
  - GET /orders/4 as staff and as the customer: Source web. Pass.
- AC7 (existing orders): covered by the migration test on a fresh database; not checked on this app's database. Pass by test.
- Non-goal (CSV unchanged): GET /api/orders.csv header is order,customer,status,created,delivery,total. Pass.

Evidence files: none written (no screenshots). Request bodies are under zforge-work/review/data/.
