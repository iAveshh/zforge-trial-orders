# Run the tests on two Node versions

## Why

The team wants to move to Node 24 and does not know whether everything works there.

## What changed

Planned: the CI test job runs once on Node 22 and once on Node 24, as two separate checks, and a failure on one does not cancel the other.

The edit is in the CI workflow file, which zforge agents may not change. A maintainer has to commit it to this branch; the exact lines are in the spec.

## How verified

Not built yet. Plan: after a maintainer commits the edit, check on this pull request that both version checks start, run the test script and report separately. Check that the committed workflow sets fail-fast to false, so a failure on one version does not cancel the other, and observe this if a version does fail. The tests zforge runs itself use Node 22 and say nothing about Node 24.

## Risk and rollback

The check name changes from one `test` to one per version. A required check named `test` must be updated or pull requests will wait for it. A Node 24 failure shows as a red check. Roll back by reverting the workflow commit and restoring any required check names.

## Out of scope

Moving to Node 24, fixing Node 24 failures, and the Node version of the zforge workflow.
