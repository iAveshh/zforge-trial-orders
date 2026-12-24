# Security review

Scan performed: yes. Read by hand from `git diff origin/main...HEAD` (no `/security-review`).

- Injection (SQL): `listPriceListNames` has no input; `getPriceList` and `loadPriceList` use `$1` parameters; `setPrice` and `setCustomerPriceList` are the existing parameterised store calls. Result: no injection.
- Injection (HTML/XSS): every new value (list name, product code and name, customer select options) goes through the `html` template, which escapes; no `unsafe` insertion. Test `escapes the name of a list` covers a `<` in a name. Result: no XSS.
- Injection (command execution, deserialization): none added. Form fields are read as strings and converted with `parseHundredths`, `formWhole` and `readWhole`. Result: none.
- Authorization and authentication: the new pages and form routes have no login, the same as every existing page (documented in the spec). Form posts pass through the existing origin check (test `refuses a form sent from another site`). Result: unchanged behaviour, accepted risk per spec.
- Secrets in code or logs: none added in the diff; no environment values or tokens written. Result: none.
- Dependency changes: no change to `package.json` or a lock file in the diff. Result: none.
- Input bounds: prices are limited to 0 to 10000000 cents; ids are limited to 1..MAX_ID. Result: bounded.

Result: no security finding.
