# Security review: storage place of a product

Scan performed. The diff against main was read by hand (migration, store, routes, docs and tests). Results:

- Injection: the place is passed to SQL as a bound parameter. The sort order in the list is a fixed text with no user input. Result: no injection path.
- Output escaping: the page prints the place through the same escaped HTML template as the other product fields. Result: no script injection path.
- Input checks: the place is trimmed and refused above 20 characters, and text with a zero byte is refused. Result: as specified.
- Authorization and authentication: no route was added or changed, and no access check was changed. The only change on the page is one more column. Result: no change to who can read or add products.
- Secrets, tokens and logging: no secret, token or environment value is in the diff, and nothing new is logged. Result: nothing to report.
- Dependencies: no package file changed. Result: no new dependency.
- Unsafe deserialization and command execution: none added. Result: nothing to report.
- Database change: the migration adds a column with a default and changes no existing data. Result: low risk, and rollback is described in the spec.

Nothing was found that needs a fix.
