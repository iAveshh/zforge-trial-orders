# Security review of issue-88

Scan performed: yes. Read by hand from the diff against origin/main (src and test files); the `/security-review` command was not used.

- Injection: the new `citiesOf` query uses a bound parameter (`ANY($1::int[])`); the customer id list comes from order rows, not from user input. The city is output through the `html` template, which escapes it (tested with `<` and `&`). Result: no issue.
- Access control: the city is shown only for orders the viewer may already list. The lookup receives only customer ids taken from the orders this viewer may list, so a customer account gets only its own customer's city. Result: no new exposure; the test "shows the City header and only the own city to a customer" covers it.
- Authentication: no change to sign-in, sessions, cookies or the access gate. Result: not affected.
- Secrets in code or logs: no secret, token or environment value added; no logging added. Result: none found.
- Dependency changes: none (no package.json or lockfile change in the diff). Result: none.
- Unsafe deserialisation or command execution: none added. Result: none found.
- Data exposure in the API and CSV: the order summary query, the list and export queries and the CSV route are unchanged, so the API and CSV fields stay as before. Result: no change.

Findings: none. No open items.
