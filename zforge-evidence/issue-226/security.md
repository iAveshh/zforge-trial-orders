# Security review: mark products that must stay cold

Scan performed by reading the diff against the main branch by hand, including the test repair committed in this run (a test file only). Each item below was examined:

- Injection: the new mark is written with a parameter in the insert (`$8`), not in the text of the query. The shared column list adds the column name only. Result: no injection path added.
- Input checks: the mark accepts only `true`, `false`, or nothing (which means false). Any other value, including `null`, a text value or a number, is refused with `invalid_input`. Result: no weaker input check than before.
- Authorization and authentication: the routes that add products and scan barcodes are unchanged. The only route edit is the products page line, inside the existing page. Result: no change to who may do what.
- Output and cross-site scripting: the "Cold" word is fixed text in the page template; product names are still escaped as before. Result: nothing new is shown unescaped.
- Secrets in code or logs: none added. The test repair only changes which migration numbers a test copies and applies. Result: nothing to remove.
- Dependencies: no change to dependency files in the diff. Result: no new packages.
- Unsafe deserialization and command execution: none added. Result: nothing to check further.
- Data: the migration adds one column with a fixed default and changes no existing rows beyond that. Rollback is described in the pull request.

Result: no security finding.
