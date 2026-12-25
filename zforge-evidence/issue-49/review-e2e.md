# End to end check: issue-49 (round 2, ai-review)

App at http://127.0.0.1:3000 (the `aiReview.e2e.ready` address). No `command` is set for this repository, so there was no command output to read. No customer or staff credentials are available to this review, so checks that need a signed-in session are covered by the trusted test run (test-output.txt), not by live requests.

## Criterion by criterion

- 1 (no session redirects or 401): pass. Live: GET /orders 303 to /sign-in; HEAD /orders not sent; GET /api/orders 401 sign_in_required; POST /api/orders 401; GET /api/products 401; GET /api/me 401; HEAD /health 303 to /sign-in. Test-run evidence: 'sends every route of the real route list ... with every spelling' passed.
- 2 (open routes): pass. Live: GET /health 200 (database ok, invoiceService ok); GET /sign-in 200 with the form (review-e2e-1.png); POST /api/sign-out 204 with no session. Test-run evidence: DB-down 503 test and sign-out session test passed.
- 3 (admin and staff unchanged): not checked live (no staff credentials). Test-run evidence: staff project passed, 1362 tests in both projects.
- 4 (customer lists): not checked live. Test-run evidence: 'lists only its own orders ...' passed.
- 5 (customer objects, 404 for foreign and unknown): not checked live. Test-run evidence: access-ownership tests passed.
- 6 (customer writes refused): not checked live. Test-run evidence: access-customer tests passed.
- 7 (customer reads outside the list refused): not checked live. Test-run evidence: access-customer tests passed.
- 8 (customer view of pages): not checked live; no customer screenshot. Test-run evidence: access-pages tests passed.
- 9 (customer GET /api/me): not checked live. Test-run evidence: 'answers its own account as 200 ...' passed.
- 10 (expired or unknown session as no session): pass. Live: GET /api/orders with an unknown session cookie 401 sign_in_required; GET /orders with it 303 to /sign-in. Test-run evidence: expired-row test passed.
- 11 (foreign origin and body checks first): pass. Live: POST /api/orders with Origin http://evil.example and a session cookie 403 foreign_origin; POST /api/orders with a malformed JSON body and no session 400 invalid_input. Test-run evidence: 413 tests passed.
- 12 (docs): not an end to end check; read README.md and docs/api.md against the spec. Pass.

Screenshots: review-e2e-1.png (sign-in page, full page, rendered with the full navigation as the page always shows it to a signed-out visitor).

Counts: 4 criteria checked live and passed (1, 2, 10, 11), 0 failed. The customer-session criteria (3 to 9) rest on the trusted test run and are not counted as live passes.
