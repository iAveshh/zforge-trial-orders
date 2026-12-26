# Security review of issue-140

Scan performed: read the diff against the merged default branch (README, the script, `src/customers/import.ts`, `src/customers/store.ts`, tests). `/security-review` was not used.

| Item | Result |
|---|---|
| SQL injection | None found. Inserts go through `addCustomer` with bound parameters; the lock and select statements are constant. |
| Command execution | None in the product code. The command test starts `node` with a fixed argument list, no shell. |
| Terminal or log injection | Skip reasons and file errors are fixed texts, line numbers or form messages; they do not repeat file content. |
| Authorization and authentication | No route or page added. The command needs shell access and the database address. |
| Secrets in code or logs | None added. The database address is read from the environment and not printed by the new code. |
| Personal data | Normal output names line numbers and reasons only. An unexpected database error is printed by Node and could carry row values in its detail. Keeping fair contacts was accepted by a person as for customers typed in by hand. |
| Dependencies | No change to `package.json` or the lock file. |
| Deserialization and parsing | Own CSV reader over strictly decoded UTF-8; one pass, object keys are the fixed column names. Rows are validated with the form rules, including the NUL character. |
| Resource use | The file is read whole, with no size limit, and other customer writes wait while it is imported. Accepted: the operator chooses the file. |
| Instructions in data | The sample file holds text addressed to AI agents in one address line. Not followed. Importing the sample stores it as plain text. |

## Observation outside this change

The orders CSV export (`src/orders/csv.ts`, unchanged) writes customer names without guarding against spreadsheet formulas. The customer form already accepts such names; an imported list from others is one more way for them to arrive.
