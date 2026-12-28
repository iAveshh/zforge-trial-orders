# Security review of issue-211

**Result:** scan performed. No new weakness that blocks. One known risk is accepted in the spec.

I read the change against the main branch.

- **Injection:** the database query takes nothing from the request. The file name is fixed in code. The link is fixed text.
- **Sign-in and permissions:** the new address is not opened to customers, so they get 403. A request without a session gets 401. Both are tested.
- **Secrets and logs:** no secrets added and no new logging.
- **Dependencies:** none added. The CSV library was already in use.
- **Unsafe data loading or command execution:** none in the change.
- **Spreadsheet formulas:** a product name starting with `=`, `+`, `-` or `@` may run as a formula when the file is opened. The file goes to an outside supplier. The spec accepts this risk and asks for the same behaviour as the orders export. Staff should avoid such product names.
