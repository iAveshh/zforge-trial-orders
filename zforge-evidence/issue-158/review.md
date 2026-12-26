# Review of issue-158

Diff against main: src/invoices/pages.ts, test/access-pages.test.ts, test/invoices.test.ts. Read by hand.

## Spec acceptance criteria

- AC1 (name and address parts on separate lines, in order): met. Test "shows the name and each part of the address on its own line".
- AC2 (empty second line, single br between parts): met. Test "leaves no gap for an empty second address line".
- AC3 (HTML characters shown as text): met. Test "shows HTML characters in the name and the address as text".
- AC4 (a customer sees the address on their own invoice; another customer's is refused): met. Assertion in test/access-pages.test.ts; refusal in test/access-ownership.test.ts.

## Correctness and quality

- customerLines is reused, so the page and the print build the same lines. It drops empty values.
- The route already loads the customer; no new query.
- No dead code and no unrelated changes. No finding in the diff needs a code change.
- Recorded test run: the test script and build exited 0.

## Open findings

1. OPEN, not fixed: the ticket's third criterion, "The country is in capital letters, as the carrier asks", is not met. The page shows the country as stored (for example "United Kingdom"), and the tests expect that casing.
   - Timeline: spec drafted 08:20 and plan 08:29 (26 December 2026); the ticket was edited at 08:36 and zforge recorded the change at 08:44; the build followed. The spec and plan were not revised.
   - Not fixed here: it is not in the approved spec, and capitals on the page alone would differ from the print, which the spec's design says shows the same address. The print is out of scope in the ticket.
   - A person decides: revise the spec, or make it a follow-up. If added, change the page rendering only; changing customerLines would also change the printed invoice and the returns print.
