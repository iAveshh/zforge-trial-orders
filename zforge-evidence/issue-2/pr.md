# Show net with shipping, tax and total on the order page

## Why

The desk adds up order amounts by hand when a customer calls, and customers ask what a draft costs on the phone. The order page now shows the three amounts the customer pays, for every order status, so the desk no longer has to add them up.

## What changed

- The order page shows a summary below the lines table with three entries in this order: "Net, with shipping", "Tax" and "Total". Amounts use the existing money format.
- The amounts come from the existing pricing function (orderTotals), the same one the invoice uses, so the page and the invoice agree to the cent. The page does not compute tax or shipping itself.
- The order route computes the totals from the order's lines and passes them to the page. The page does not call the invoice service, so it still renders while that service is down.
- Tests added: the four order statuses; the rounding of tax half up; the match with the invoice for placed and shipped orders; the page rendering while the invoice service is down.
- No stored data, no migration, and the order list and the invoice pages are unchanged.

## How verified

Test command `bash scripts/test.sh && npm run build` exited 0: 102 tests passed in 11 files, and the build passed. Automated tests cover the criteria below. The narrow-screen layout was not checked visually.

- AC1: test/orders.test.ts "shows the net with shipping, the tax and the total on every status" (three labelled entries, in order) - passed
- AC2: test/orders.test.ts "shows the net with shipping, the tax and the total on every status" (net 27.50 for 20.00 of lines and 7.50 shipping) - passed
- AC3: test/orders.test.ts "rounds the tax half up, to the cent" (tax 0.03 for 2.5 cents) - passed
- AC4: test/orders.test.ts "shows the net with shipping, the tax and the total on every status" (total 31.50 = net plus tax) - passed
- AC5: test/orders.test.ts "shows the net with shipping, the tax and the total on every status" (draft, placed, shipped and cancelled orders) - passed
- AC6: test/orders.test.ts "shows the amounts of the invoice for placed and shipped orders" (page matches the invoice to the cent) - passed
- AC7: test/invoice-service-down.test.ts "shows the amounts on the order page while the invoice service is down" (status 200 with the service stopped) - passed
- AC8: manual check of the diff: only the GET order handler in src/orders/routes.ts changed, the order list route is untouched - passed
- AC9: full test suite and build (bash scripts/test.sh and npm run build) - passed

Not verified: the layout of the summary on narrow screens was not checked visually, although the spec lists it as a risk.

Also run: a manual security review of the change (no findings), and an inline simplify pass (no changes needed). The /security-review skill was not available in this run, so the security review was manual.

## Risk and rollback

Risk is low: the change is read-only and touches one page and one route. Amounts on drafts can change until the order is placed, and the page labels nothing as final. Rollback is reverting the commit; no data migration is involved.

## Out of scope

- The order list (/orders), the invoice, its numbering and its print page.
- The invoice service and any change to its arithmetic.
- Any new pricing rule: shipping stays at the flat 7.50 and tax stays per line.
- Line totals and shipping rows on the order page.
