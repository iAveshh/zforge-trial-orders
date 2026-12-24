# Review: order e-mails resend (issue-54)

Reviewed: `git diff origin/main...HEAD` on branch zforge/issue-54 (src, db, docs, test). Reviewed by reading the diff; no code changed in this stage.

## Spec compliance (acceptance criteria)

- AC1 (list all e-mails of the order, oldest first, "No e-mails" when empty): covered by `test/order-emails.test.ts` ("shows No e-mails...", "lists the e-mails of this order only..."). Met.
- AC2 (only this order's e-mails): covered by "lists the e-mails of this order only...". Met.
- AC3 (Resend button only for sent/failed): covered by "gives a Resend button only to sent and failed e-mails...". Met.
- AC4 (API 200 with e-mail, status waiting): "resends a sent e-mail" and "resends a failed e-mail" in `test/emails.test.ts`. Met.
- AC5 (waiting refused with 409 wrong_status, unchanged): "answers 409 wrong_status for a waiting e-mail..." and the store test. Met.
- AC6 (404 not_found for missing e-mail): "answers 404 not_found for an e-mail that does not exist". Met.
- AC7 (button resends, redirects to order, shows waiting): "resends a failed e-mail from the page...". Met.
- AC8 (subject and body unchanged): asserted by the `toEqual` in "resends a sent e-mail". Met.
- AC9 (migration accepts sent and failed, refuses other statuses): "stores a new e-mail as waiting and accepts sent and failed, but refuses any other status". Met.
- AC10 (`GET /api/emails` unchanged): existing "returns the e-mails newest first, with exactly the documented keys" test still passes. Met.

## Findings

1. Migration name (nit, resolved as documented). The spec and the earlier pr.md draft name the migration `005_resend.sql`; the code uses `db/migrations/008_resend.sql`. The plan (plan.md, line 7) records this as deliberate: the owner's PR comment asks for 008 because 005 to 007 belong to other changes that land first. Resolution: no change. The name in pr.md is 008.
2. Migration down step (no finding). `008_resend.sql` has only an up step, as the spec's Design section requires. The rollback path is described in the spec and pr.md.
3. Correctness of resend (no finding). The UPDATE is conditional on status, so two resends cannot both change a row. The second read only chooses the error. The form route uses the `orderId` from RETURNING.
4. Dead code, unrelated changes (no finding). The diff touches only the files the spec names. The `EmailRow` type is used by the store and the page.

Open findings: none. Nothing was fixed in this stage, so no commit is needed.
