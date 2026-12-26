# Security review of issue-131

Scan performed: manual reading of the diff against main, after main was merged into the branch.

- Injection: the new queries pass ids, amounts, status and reference as parameters. The only interpolated text is a constant column list. The invoice page adds two formatted numbers through the escaping html template. No finding.
- Authentication and authorization: [REDACTED], so a customer account gets 403; without a session 401. Both are tested. Staff and admin may pay any customer's invoices, as with the single call. Invoices of different customers are refused. No finding.
- Cross-site requests: the route is a POST behind the shared foreign-origin check in src/app.ts, as the other routes. No finding.
- Input validation and abuse: card token at most 200 characters; amount a whole number within the safe integer range; 1 to 100 different ids within the integer column range; the 100 KB body limit applies. No finding.
- Money integrity: rows are locked before the open amount is read, so concurrent calls cannot take more than is open. A repeated request can charge twice while enough is open; the spec accepts this and leaves it to a separate ticket.
- Secrets in code or logs: no secrets in the diff. The failed-payment line holds invoice number, order and customer ids, amount, status and provider reference; a person accepted this for the new call on the pull request. The error text of a throwing provider is left out of that line. The error is rethrown, and the shared 500 handler in src/app.ts (not changed here) writes it to stderr, as it already does for the single payment call. Tested for the card token and customer details in the failed-payment lines only.
- Dependency changes: none (package files, workflows and scripts are not in the diff).
- Unsafe deserialization or command execution: none added.
- Database migration: drops the unique index payments_one_success, which was the database's guard against a second succeeded payment; the row locks in both payment calls now take that role. An old instance running during the deploy would charge whole totals on partly paid invoices (in the spec's risks).
- Merge: the address display from the merged change stays escaped and is shown only to those who may open the invoice.
