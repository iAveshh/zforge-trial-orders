# End to end

The app did not start this round, so nothing was exercised on it: no requests and no screenshots.

`zforge-work/e2e/app.log` holds only a Node error: `TypeError: Invalid URL`, with `input: 'undefined'`, thrown from an inline script (`[eval]`). It matches `scripts/start-review.sh:8`, which parses `DATABASE_URL` or `ZFORGE_DB_URL`: neither was set when the start command ran. The cause is the start environment; the change does not touch the start script or any configuration.

Criteria 1 to 7 were not tried live. Each was checked by reading the code and by a named test in `test/products-weight-display.test.ts`, which requests the products page and the API of a test instance of the app. zforge's own test run passed (exit code 0).
