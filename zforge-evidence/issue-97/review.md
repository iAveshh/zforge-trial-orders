## Review of issue-97: delivery note on orders

Checked against `zforge-evidence/issue-97/spec.md`, the plan and `git diff origin/main` (code, tests, docs).

## Spec compliance

- AC1 (form and `POST /api/orders` take an optional `deliveryNote` of at most 200 characters): met. `readNewOrder` reads it with `max: 200`, trims before measuring, and maps empty to `null`. The form has `<input name="deliveryNote" maxlength="200">`. Tests: `test/orders.test.ts`, "reading a new order" and "order delivery note in the API and the form".
- AC2 (API has `deliveryNote` or `null`; page shows "Delivery note"): met. `getOrder` returns `deliveryNote`; `orderPage` shows a `Delivery note` entry only when set. Tests: "takes deliveryNote on POST /api/orders and returns it in the order" and "shows the delivery note on the order page, escaped".
- AC3 (orders created before the change have `null`): met. Migration adds a nullable column with no backfill. Test: `test/delivery-note-migration.test.ts`, "adds a nullable delivery_note column ... and leaves existing orders null".

## Findings

1. **Migration number differs from the spec and plan (open, not fixed).** The spec and plan name `db/migrations/017_delivery_note.sql`, but migration 017 already exists as `017_discount_code.sql`, so the change uses `019_delivery_note.sql` and its test is named "migration 019". The number is correct for the repository; the approved spec and plan still say 017. Left open for the human reviewer to note; no code change was made.
2. **`createOrder` parameter order (checked, no defect).** `deliveryNote` was inserted before `discountCode`. The only caller that passes a fourth argument is `src/orders/routes.ts`, which was updated. `src/seed.ts` and the other tests pass three arguments, which still works because of the default. `npm run build` and the type check pass.
3. **Length rule between app and database (checked, no defect).** The app measures JavaScript string length (UTF-16 units) and the database `char_length` counts code points. A value the app accepts has no more code points than JavaScript length, so it is always within the database `CHECK`. The app limit is never looser than the database.
4. **Escaping and SQL (checked, no defect).** The order page shows the text through the same template escaping as `note`; a test checks `<b>` is shown as `&lt;b&gt;`. The insert uses bound parameters.
5. **Scope (checked, no defect).** No change to `SUMMARY`, the list API, the CSV export or the invoice. `test/orders.test.ts` "keeps the API list as it was" still passes. `docs/api.md` documents the field and states that the list does not carry it.

## Resolution

- Findings 2 to 5: no change needed.
- Finding 1: open. The change is correct; the approved spec and plan need the migration number corrected by the human who approves the spec.
- No code was changed in this verify run, so nothing was committed.

## Test result

`zforge-evidence/issue-97/test-result.json` records exit code 0 for `bash scripts/test.sh && npm run build`. The test output shows all test files passing.
