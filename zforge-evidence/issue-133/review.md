# Review of issue-133

Reviewed the diff against origin/main: README.md, src/invoices/store.ts, test/payment-failed-log.test.ts.

## Findings

1. Resolved. Commit 343f81a ("Log the whole case of a failed payment"), made after the earlier verification and AI review, wrote a second line, `payment case`, holding the invoice, the order and the whole customer record, including name, email and address. This broke the spec (Design: no name, email or address), criterion 6 in intent, the README sentence about the line, and the recorded answer to the AI reviewer's decision (no names, no email, no address). It also added two reads after the commit, so a failing read would have changed the caller's response (criterion 7). The earlier tests would not have caught it, because they only looked at lines starting with `payment failed`. Fix: the function and its call are removed, and the declined and error tests, through the API and the web form, now require that the payment failed line is the only `console.log` call. Committed and pushed; the test script and the build passed after the fix.

No other finding needs a fix.

## Spec compliance

- AC1: a declined answer writes one line, tested through the API and the web form. Met.
- AC2: an `error` answer writes one line, tested through the API and the web form. Met.
- AC3: a provider call that throws writes one line with `no_answer` and `none`, the same error is rethrown, the caller gets the same 500 and no attempt is recorded. Met.
- AC4: the tests compare the exact line with the invoice and the stored provider reference. Met.
- AC5: a successful payment writes no such line. Met.
- AC6: the line is built from the invoice number, ids, amount, status and reference only, and no other message is logged for a declined or error payment. Met.
- AC7: the recorded values and thrown errors are as before. The existing payment tests passed. Met.

## Correctness and quality

- `payInvoice` is the only caller of `charge`, and both the API and the web form reach it.
- The customer id is read on the transaction's own client, with no lock on the order.
- The line is written before the attempt is inserted, so it remains when recording fails. A test covers this.
- The optional `chargeFn` defaults to `charge`; the route passes three arguments as before.
- No dependency change or migration.

## Limits, within the spec

- A database failure after a successful charge writes no `payment failed` line.
- The reference of a real provider should be checked to stay on one line; the stand-in makes its own.
