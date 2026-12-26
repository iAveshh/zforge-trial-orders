# Log each failed payment

## Why

When a payment fails, support finds nothing in the log and has to ask the customer.

## What changed

Each payment that the provider declines or answers with an error writes one plain line to standard output, starting with `payment failed`. It holds the invoice number, order id, customer id, amount in cents, the provider's status and the provider's reference.

A provider call that throws writes the same line with `status=no_answer` and `reference=none`, and the error continues as before. Successful payments write nothing. The line never holds the card token, a name, an email or an address.

`payInvoice` takes an optional charge function so the throwing case can be tested. The README describes the new line.

During verification a second log line, which wrote the whole customer record including name, email and address, was removed. It had been added after the earlier verification.

## How verified

The configured test script (type check, application tests and invoice service tests) and the build passed, run again after that removal. The new tests are in test/payment-failed-log.test.ts.

- AC1: test/payment-failed-log.test.ts, "is written once for a declined payment through the API" and "is written once for a declined payment through the web form" - passed
- AC2: test/payment-failed-log.test.ts, "is written once for a error payment through the API" and "is written once for a error payment through the web form" - passed
- AC3: test/payment-failed-log.test.ts, "is written once when the injected provider throws, and nothing is recorded" and "leaves the caller the same 500 when the provider throws" - passed
- AC4: test/payment-failed-log.test.ts, the two "through the API" tests, which compare the whole line with the invoice and the recorded attempt - passed
- AC5: test/payment-failed-log.test.ts, "is not written for a successful payment" - passed
- AC6: test/payment-failed-log.test.ts, the declined and error tests through the API and the web form, which require the line to be the only console log call, and the injected provider test - passed
- AC7: test/invoices.test.ts, the existing payment tests, and the response checks in test/payment-failed-log.test.ts - passed

Not verified: no manual run of the application in this verification, and no real payment provider. The case of a provider call that throws is shown only by tests, since the stand-in provider never throws.

## Risk and rollback

This touches the payment path: it adds logging and one read of the order's customer id. Whoever reads the log can now see internal ids, invoice numbers, amounts and provider references. A real provider's reference should be checked to stay on one line. A database failure after a successful charge writes no such line.

No migration or configuration change. Revert the pull request to roll back.

## Out of scope

A page for support, logging of refunds or successful payments, and log storage, retention or alerting.
