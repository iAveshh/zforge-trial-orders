# End to end check of issue-9 (PR 19)

The app ran at http://127.0.0.1:3000 (the database was empty). I created the fixtures through the API: customer 1 (Harbour Hardware), product 1 (BOLT-M6), then:
- order 1: draft, line of 5 BOLT-M6, placed, invoiced (INV-2026-00001), shipped;
- order 2: draft, no invoice, cancelled.

## Checks

1. AC4, POST /api/orders: pass. `invoiceNumber` is null on the new draft.
2. AC4, POST /api/orders/1/lines: pass. `invoiceNumber` is null.
3. AC4, POST /api/orders/1/place: pass. `invoiceNumber` is null (not invoiced yet).
4. AC4, POST /api/orders/1/invoice: pass. The invoice is INV-2026-00001, id 1.
5. AC4, POST /api/orders/1/ship: pass. `invoiceId` 1 and `invoiceNumber` "INV-2026-00001".
6. AC1 and AC2, GET /orders/1: pass. HTML `<a href="/invoices/1">Invoice INV-2026-00001</a>`.
7. AC1, screenshot /orders/1 as review-e2e-1.png: pass. The link reads "Invoice INV-2026-00001".
8. AC4, POST /api/orders/2/cancel: pass. `invoiceNumber` is null.
9. AC3, GET /orders/2 (no invoice): pass. No `/invoices/` link.
10. AC5, screenshot /orders as review-e2e-2.png: pass. The list is unchanged and shows no invoice numbers.

AC6 is not an end to end check. It rests on zforge's trusted test record (test-result.json, exit 0; test-output.txt, 133 tests passed).

Passed: 10. Failed: 0.
