# Import customers from a CSV list

## Why

New customers from the trade fair are typed in by hand, one at a time.

## What changed

A new command, `node scripts/import-customers.mjs` followed by the file path, adds the customers of a list in the columns of the sample file. It needs a build first. It skips rows the customer form would refuse, rows with a wrong number of fields and emails already known (upper and lower case ignored), prints each skipped line number with a reason, and reports how many were added and skipped. A file that is not such a list adds nobody and exits with a non-zero code. The import is one transaction. A README section says how to run it. No new dependency and no schema change.

## How verified

The project test script and the build were run again after the default branch was merged in, and passed. The tests use temporary databases; one builds into a temporary directory and runs the command.

- AC1: test/customers-import-command.test.ts "imports the sample file into an empty database, and adds nobody the second time", and test/customers-import.test.ts "adds the good rows of the sample file and skips lines 6, 7 and 9" - passed
- AC2: test/customers-import.test.ts "prints one line for each skipped row and then the totals" - passed
- AC3: test/customers-import-command.test.ts "imports the sample file into an empty database, and adds nobody the second time" - passed
- AC4: test/customers-import.test.ts "compares emails without regard to case, and a skipped row does not claim its email" - passed
- AC5: test/customers-import.test.ts "reads quoted commas and doubled quotes, a byte order mark, CRLF and no final line end" and "adds the good rows of the sample file and skips lines 6, 7 and 9" - passed
- AC6: test/customers-import.test.ts "skips a row that breaks a rule of the form or has a wrong number of fields, and adds the rest" - passed
- AC7: test/customers-import.test.ts "ends with a message and adds nobody for a wrong header", "ends with a message and adds nobody for a missing file" and "ends with a message and adds nobody for a folder", and test/customers-import-command.test.ts "adds nobody and exits with a non-zero code for a file with not UTF-8" and "adds nobody and exits with a non-zero code for a file with broken quoting after a good row" - passed
- AC8: test/customers-import.test.ts "adds each email once when two imports of the sample run at the same time" (function level) - passed

Not verified: two command processes running at the same time, and no manual run of the command was made.

## Risk and rollback

The command writes customer data and runs pending database migrations. Other customer writes wait while an import runs; the file size is not limited. An unexpected database error is printed as Node reports it. The sample file holds one address line with text addressed to AI agents; it is imported as plain text, so do not load the sample into a database with real customers. Rollback is a revert; customers already imported stay and would have to be removed by hand.

## Out of scope

A page or API route for the import, updating existing customers, and making email unique for the form and the API. The orders CSV export does not guard customer names against spreadsheet formulas; this change does not alter it.
