# Security review

Scan performed: yes. I read the diff against `origin/main` by hand.

- Injection: the new SQL uses placeholders (`$1`, `$2`). The note is shown through the escaping template, and a test shows markup as text.
- Authorization: [REDACTED], and the tests check that the note is not reached on any customer-visible page or answer.
- Authentication: no change to sign-in, sessions or cookies.
- Secrets: none added to code, logs, tests or evidence.
- Dependencies: no change to package files.
- Unsafe deserialization or command execution: none added.
- Input limits: the note is trimmed and limited to 500 characters; a NUL character is refused by the shared text reader.

Result: no issues found.
