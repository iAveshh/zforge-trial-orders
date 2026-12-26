# End to end

Exercised through the API on the running app, with the admin, staff and customer review sessions. No screenshots: the change has no page.

1. Pass. `GET /api/orders/1`: as a draft (admin) 200, equal to the add-line answer, `shipment` and `invoiceId` null; shipped (staff) 200, equal to the ship answer; invoiced (admin) `invoiceId` 1, the created invoice.
2. Pass. `GET /api/orders/999999` as admin: 404 `not_found`, "Order not found".
3. Pass. As customer 1: own order 1 answers 200; order 2 of customer 2 answers 404 with the same body as id 999999. Staff read order 2 with 200, so it exists.
4. Pass. `GET /api/orders/1` without a session: 401 `sign_in_required`.
5. Not run on the app (documentation). Checked by reading `docs/api.md` and by the passing test in `test/docs.test.ts`.

Also tried: `GET /api/orders/abc` answers 404 `not_found` to admin and 403 `not_allowed` to a customer, as the spec says.

Load: 80 simultaneous reads, all 200, slowest 175 ms.
