# End to end checks

Run against the app at http://127.0.0.1:3000 with the staff session, and the customer session for criterion 9.

1. Pass. `POST /api/products` with a barcode in spaces: 201, barcode trimmed.
2. Pass. Barcode missing, `null` and blank: three 201, all listed with `barcode: null`.
3. Pass. Wrong check digit, 12 digits, a letter, a JSON number: four 400, nothing added.
4. Pass. Taken barcode: 409 `barcode_taken`, nothing added. 60 requests at once: one 201, 59 409, one product listed.
5. Pass. `GET /products` has the optional field. Form post: 303, then the scan finds the product. A form post with a taken barcode shows an error page (409) that names the barcode.
6. Pass. Scan of `4006381333931`: 200 with the product.
7. Pass. Scan of `1000000000009`: 404 `not_found`.
8. Pass. Scan with a missing, blank, wrong and numeric barcode: four 400.
9. Pass. Scan with the customer session: 403 `not_allowed`.
10. Not run on the app: it is about documentation, shown by the passing test in `test/docs.test.ts` and by reading `docs/api.md`.

The burst command prints only status counts. For criteria 3 and 8 the error code `invalid_input` was read live for a wrong check digit; for the other bad values it comes from the passing tests.

`review-e2e-1.png` shows the sign-in page, because the screenshot command has no session. The form was checked through its HTML and form posts, not visually in a browser.
