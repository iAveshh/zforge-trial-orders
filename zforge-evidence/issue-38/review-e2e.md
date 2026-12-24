# End to end review, issue-38 (PR 65)

App: http://127.0.0.1:3000 (started by zforge; `ready` answered). Access: `api` and `browser` (`aiReview.e2e.use`).

The app database was empty, so I created test data through the API: products E2E-1 (1250), E2E-2 (800), E2E-3 (500); customers E2E Harbour (on price list E2E trade) and E2E Plain (no list); list E2E trade with E2E-1 at 1000 and E2E-2 at 800; orders 1 and 2; invoices INV-2026-00001 and INV-2026-00002.

## Criterion by criterion

- **AC1 (agreed line stores list price, agreed flag, normal price at that time; holds when list equals normal): pass.** `POST /api/orders/1/lines` gave E2E-1 unitPriceCents 1000, agreedPrice true, normalPriceCents 1250; E2E-2 with list price 800 equal to normal gave agreedPrice true, normalPriceCents 800.
- **AC2 (no list, or product not on list: agreed false, normal null): pass.** Order 1 line E2E-3 (not on the list) and order 2 line E2E-1 (customer with no list) both gave agreedPrice false, normalPriceCents null.
- **AC3 (lines before migration 010 read false/NULL): not exercised in the app.** The API cannot create rows written before migration 010. Checked by `test/agreed-prices-migration.test.ts` (passed in the trusted run).
- **AC4 (later price changes do not change an existing line): pass.** After placing order 1, the list price of E2E-1 was changed from 1000 to 900. Invoice 1's page still shows unit price 10.00 and the label `Agreed price, normal price 12.50`. The product price change has no API endpoint here; the test `keeps the three values of a line when the product price and the list price change later` covers it (passed).
- **AC5 (invoice page label, two decimals): pass.** `GET /invoices/1` contains `E2E-1 E2E widget<br>Agreed price, normal price 12.50` and `E2E-2 E2E bolt<br>Agreed price, normal price 8.00`. The plain line E2E-3 has no label. Screenshot: review-e2e-1.png.
- **AC6 (printable invoice label, two decimals): pass.** `GET /invoices/1/print` contains `<td>E2E-1 E2E widget<br>Agreed price, normal price 12.50</td>` and the E2E-2 equivalent. Screenshot: review-e2e-2.png.
- **AC7 (non-agreed cells unchanged): pass.** Invoice 2 (customer with no list) shows `<td class="name">E2E-1 E2E widget</td>` on the page and `<td>E2E-1 E2E widget</td>` in the print, with no label. Screenshot of that print: review-e2e-3.png. The golden copies are checked by tests (passed).
- **AC8 (printable invoice of pre-010 lines byte-for-byte unchanged): not exercised in the app.** Checked at renderer level by the golden test `test_plain_order_renders_as_before` (passed), as the plan states.
- **AC9 (totals unchanged): pass.** Invoice 1: net 40.50 (lines 33.00 plus shipping 7.50), tax 6.60, total 47.10. Invoice 2: net 32.50, tax 5.00, total 37.50. Both match the line arithmetic. The existing invoice tests passed.
- **AC10 (invoice service input checks): not exercised in the app.** The service is reached only by the app. Checked by `test_refuses_bad_agreed_price_facts` and `test_plain_order_renders_as_before` (passed).
- **AC11 (pre-010 list-priced line shows no label, also after this change): not exercised in the app.** Pre-010 rows cannot be created through the API. Checked by the invoice tests `leaves an older line unmarked...` and `prints the label of an agreed line, and no label for an older line` (passed).

## Evidence files

- review-e2e-1.png: invoice page of INV-2026-00001 (both labels, plain line unmarked, totals).
- review-e2e-2.png: printable invoice of INV-2026-00001 (both labels, shipping and totals).
- review-e2e-3.png: printable invoice of INV-2026-00002 (no label on the plain line).

## Result

Exercised: 7 passed, 0 failed. Criteria 3, 8, 10 and 11 were not exercised through the app; they are checked by tests only, as noted above.
