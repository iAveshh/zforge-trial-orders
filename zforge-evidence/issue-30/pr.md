# Returns: credit note

## Why

The customer needs a printable paper for the goods that came back. A return was recorded and refunded, but no document showed what was returned and what is paid back. The credit note is made by the invoice service, as the invoices are. The ticket also renames the return's `state` field to `condition`, so it is not mixed up with the status of the order.

## What changed

- `GET /returns/:id/print` answers an HTML page titled and headed "Credit note". It shows the customer, each returned line (code and name, quantity, unit price, tax rate, tax, net) and the total, which is the return's refund. There is no Shipping row.
- The page is made by the invoice service. The app sends the return's lines, with `before` (the pieces of the same line that earlier returns brought back), `show_shipping` false, the title "Credit note" and no number. The app shows the page only when the service's net, tax and total equal its own figures. Otherwise the answer is a 502 error page that carries the message and `data-code="totals_differ"`. An unavailable service gets a 502 error page with the message and `data-code="invoice_service_unavailable"`. An unknown or malformed id is a 404 error page with `data-code="not_found"`.
- The tax of a line is taken on the cumulative pieces (`before` plus quantity, minus the tax of `before`), the same rule as the refund. Two returns of one line therefore print totals that add up to the refunds, and a line named twice prints one row.
- The invoice service accepts the optional `title`, `show_shipping` and `before`. Without them the invoice page and its totals are unchanged.
- The return's `state` is renamed to `condition` in the API (request and answers), in the database (migration `013_return_condition.sql`, existing values kept) and in `docs/api.md`. A body with `state` and no `condition` is refused with 400.
- Printing changes no stock, refund or order status.

## How verified

- Tests: the project's test command (type check, the app's tests, the invoice service's Python tests) and the build passed on this branch with exit 0. The output is in `test-output.txt`.
- Acceptance criteria (spec, `spec.md`):
- AC1: test/returns-print.test.ts - shows the title, the customer, each returned line with its tax, and the refund as the total (AC1) - passed
- AC2: test/returns-print.test.ts - shows the title, the customer, each returned line with its tax, and the refund as the total (AC1), which checks the customer name and address, the line row and the total - passed
- AC3: test/returns-print.test.ts - sends a credit note: its title, no shipping, no number, and before on each line (AC4); test/returns-print.test.ts - answers 502 with the message and no credit note when its totals differ (AC7) - passed
- AC4: invoice-service/test_server.py - test_credit_note_has_its_title_and_no_shipping_row; invoice-service/test_server.py - test_plain_order_renders_as_before (the invoice page is unchanged) - passed
- AC5: test/returns-print.test.ts - prints each return of a line after the pieces before it, and the totals agree with the refunds (AC5) - passed
- AC6: test/returns-print.test.ts - prints one row for a line named twice, with the pieces added, and the total of the refund (AC6) - passed
- AC7: test/returns-print.test.ts - answers 502 with the message and no credit note when its totals differ (AC7), and refuses an answer whose net, tax or total alone differs (AC7) - passed
- AC8: test/returns-print.test.ts - answers 502 "did not answer" for an error status, for a bad answer, when the service is down, and when it never answers (AC8) - passed
- AC9: test/returns-print.test.ts - answers 404 for an unknown or a malformed return (AC9) - passed
- AC10: test/returns-input.test.ts - refuses a condition other than unopened or damaged, with the message of the spec (AC3); test/returns-api.test.ts - takes condition only: the old state field is refused with 400 (AC3) - passed
- AC11: test/returns-api.test.ts - takes condition only, and the answer has no state (AC3), which covers the POST and GET answers - passed. The refund route's answer (`POST /api/returns/:id/refund`) is covered only by reading `src/returns/store.ts`, not by a test that checks for `condition`: not verified separately.
- AC12: test/returns-condition-migration.test.ts - renames returns.state to condition, keeps each return value, and records the migration - passed
- AC13: test/returns-print.test.ts - changes no stock, refund or order status when it prints (AC13) - passed
- AC14: test/returns-print.test.ts - prints a return that is not refunded, with no invoice yet (AC14) - passed
- AC15: invoice-service/test_server.py - test_refuses_bad_title_show_shipping_and_before; invoice-service/test_totals.py - test_before_absent_or_zero_gives_the_same_totals - passed
- AC16: manual check - `docs/api.md` read against the spec and searched for `state`: no mention of `state` for a return remains. The error table's new rows were not checked line by line - passed for the `state` part; the rest not verified.
- Not verified: the deploy order (the invoice service must be deployed before or with the app, see Risk and rollback) is not checked by any test here. The migration runs on a live database only at deploy time; the migration test covers a rename of existing rows on a test database.
- Known gap, not changed by this branch: the app has no authentication, so `GET /returns/:id/print` (like the other GET routes) can be read by any caller who knows a return id.
- Deviation from the spec, for the approver: the spec names the codes `totals_differ` and `invoice_service_unavailable` for the print route. Those codes are in the error page's `data-code` attribute and in the message text, but the print route answers an HTML page, not the JSON error shape of the API. The approver must accept this or ask for a change.

## Risk and rollback

- Breaking API change: clients that send or read `state` on returns stop working at once. No alias is kept. The requester's clients must move to `condition` with the release.
- Release order: deploy the invoice service before, or together with, the app. An older invoice service ignores `before`, so a second return would be refused with `totals_differ` rather than shown wrong.
- Migration 013 renames a column on `returns`, which takes a short lock. The table is small; run it in a quiet period. Old and new app instances cannot run together: stop the old app before the migration, because the old app still queries `state`.
- Migration 012 (`012_order_warehouse.sql`, from the merged main) is on this branch, so 013 follows it in order. A database that has 013 applied before 012 would be refused by the migrator, so the two must be applied in order.
- Rollback: stop the new app, then run `BEGIN; ALTER TABLE returns RENAME COLUMN condition TO state; DELETE FROM schema_migrations WHERE name = '013_return_condition.sql'; COMMIT;`. The app refuses to start while a recorded migration's file is missing, so the DELETE is required. Then revert the app commit, then the invoice service commit. An older invoice service would print a credit note as "Invoice" with a Shipping row, so the app is reverted first. No data is lost in either direction.

## Out of scope

- Numbers for credit notes, and numbers without gaps.
- Sending the credit note by e-mail, and a credit note button on the order page.
- Shipping on the credit note (the refund never includes shipping).
- Any change to the refund rule, the stock rules, the return rules or the order status.
- Authentication for the print route and the other GET routes (a gap in the app as it is).
