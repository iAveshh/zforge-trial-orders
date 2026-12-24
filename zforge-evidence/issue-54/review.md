# Review: issue-54 order e-mail resend

Reviewed by reading `git diff origin/main...HEAD` (source, migration, docs and tests) against `spec.md` and `plan.md`.

## Spec compliance

- AC1-AC3 (order page lists the e-mails oldest first, "No e-mails", Resend button only for `sent` and `failed`): `src/orders/pages.ts` `emailsSection`, `src/orders/routes.ts`; covered by `test/order-emails.test.ts`.
- AC2 (only this order's e-mails): `listEmailsOfOrder` filters by `order_id`; covered by `test/order-emails.test.ts` and `test/emails.test.ts` "lists only the e-mails of the given order".
- AC4-AC6 (API resend 200, 409 `wrong_status`, 404 `not_found`): `src/emails/store.ts` `resendEmail`, `src/emails/routes.ts`; covered by `test/emails.test.ts` "POST /api/emails/:id/resend".
- AC7 (form resend redirects to the order): `src/emails/routes.ts` form route; covered by `test/order-emails.test.ts` and `test/emails.test.ts` "POST /emails/:id/resend (form)".
- AC8 (subject and body unchanged): the UPDATE sets only `status`; covered by the 200 test in `test/emails.test.ts`, which compares the full response.
- AC9 (migration accepts `sent` and `failed`, refuses others): `db/migrations/008_resend.sql`; covered by "the e-mail outbox table" test.
- AC10 (`GET /api/emails` unchanged): `src/emails/store.ts` `listEmails` is not modified; covered by the existing "GET /api/emails" tests, which pass.

## Findings

1. Migration file name differs from the spec. `spec.md` names `db/migrations/005_resend.sql`, but `005_returns.sql` already exists on main, so the change uses `008_resend.sql`. The number is correct and no code depends on the name. The spec is stale on this point; no code change. Resolved: no change needed.
2. `resendEmail` runs a second SELECT only when the UPDATE returns no row, as the spec requires. The UPDATE is atomic, so two concurrent resends cannot both change the row. No defect.
3. The form route calls `resendEmail` once and reads `orderId` from its result, so the redirect and the change use the same row. No defect.

No open findings. Tests: `bash scripts/test.sh` and `npm run build` exited 0 (226 tests passed, 19 files).
