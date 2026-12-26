# End to end

Checked on the running app with `review http`, using the review accounts. No screenshots: the change has no page.

1. Pass. `GET /api/orders/1`: as a draft (admin) 200, equal to the add-line answer, `shipment` and `invoiceId` null; shipped (staff) 200, equal to the ship answer; after invoicing (admin) `invoiceId` 1, the id of the created invoice.
2. Pass. `GET /api/orders/999999` as admin and as customer: 404 `not_found`.
3. Pass. As customer 1: `GET /api/orders/1` (own) 200; `GET /api/orders/2` (of customer 2) 404 `not_found`, the same body as for the unknown id. Staff read order 2 with 200.
4. Pass. `GET /api/orders/1` without a session: 401 `sign_in_required`.
5. Not exercised on the app (documentation). Shown by the passing test in `test/docs.test.ts` and by reading `docs/api.md`.

Also: `GET /api/orders/abc` as admin answers 404 `not_found`, as the spec says.

Load: 80 reads at once (admin and customer), all 200, slowest 189 ms.

Clashes with issue-133 and issue-143: none found. A product with a barcode was ordered, and the order answer keeps its shape.
