# Review of issue-133

Reviewed the diff against origin/main: README.md, src/invoices/store.ts, test/payment-failed-log.test.ts. No code was changed in this run.

## Spec compliance

- AC1: a declined answer writes one line, tested through the API and the web form. Met.
- AC2: an `error` answer writes one line, tested through the API and the web form. Met.
- AC3: a provider call that throws writes one line with `no_answer` and `none`, the same error is rethrown, the caller gets the same 500 and no attempt is recorded. Met.
- AC4: the tests compare the exact line with the invoice and the stored provider reference. Met.
- AC5: a successful payment writes no such line. Met.
- AC6: the line is built from the invoice number, ids, amount, status and reference only. Met.
- AC7: the recorded values and thrown errors are as before. The existing payment tests passed in the recorded run. Met.

## Correctness and quality

- `payInvoice` is the only caller of `charge`, and both the API and the web form reach it.
- The customer id is read on the transaction's own client, with no lock on the order. The invoice refers to an existing order.
- The line is written before the attempt is inserted, so it remains when recording fails. A test covers this.
- The optional `chargeFn` defaults to `charge`; the route passes three arguments as before.
- No dead code, unrelated change, dependency change or migration.

## Findings

None that need a fix.

## Limits, within the spec

- A database failure after a successful charge writes no `payment failed` line.
- The reference of a real provider should be checked to stay on one line; the stand-in makes its own.
