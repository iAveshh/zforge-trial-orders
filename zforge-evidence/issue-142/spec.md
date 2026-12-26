# Run the tests on two Node versions (issue-142, #142)

## Problem

The team wants to move to Node 24 and does not know whether everything works there. The repository's CI workflow (`.github/workflows/ci.yml`) has one job, `test`, which runs on Node 22 only.

**This change needs a person to make the edit.** The only file to change is under `.github/workflows/`, which zforge agents are not allowed to edit. Approving this spec does not lift that rule.

## Goals

- Each pull request is tested on Node 22 and on Node 24.
- The result of each version can be read on its own.

## Non-goals

- Moving to Node 24.
- Fixing anything that fails on Node 24.
- Changing the Node version of the zforge workflow (`.github/workflows/zforge.yml`).
- Changing `engines` in `package.json` (`>=22` already allows 24), `@types/node`, or the "Node 22" requirement in the README.

## Design

A maintainer applies this change to the `test` job in `.github/workflows/ci.yml`, as a commit on the pull request branch `zforge/issue-142`. The best time is after the pull request opens and before the build starts, so that verification and the AI review see the real change.

Add under `runs-on`, at the same level:

```yaml
    strategy:
      fail-fast: false
      matrix:
        node-version: [22, 24]
```

In the `actions/setup-node` step, replace `node-version: 22` with:

```yaml
          node-version: ${{ matrix.node-version }}
```

- GitHub then runs the job once per version, as two checks: `test (22)` and `test (24)`. Each has its own Postgres service and log.
- `fail-fast: false` keeps one version running when the other fails. By default GitHub cancels it.
- All steps run on both versions, including `node scripts/deploy-sandbox.mjs`, so the build and the application start are also tried on Node 24.
- The triggers (pull requests and pushes to `main`), permissions, pinned actions and Postgres image stay as they are.

No application code, API, database schema or dependency changes.

The zforge build stage has no file of its own to change. It must not work around the rule, for example by switching Node versions inside `scripts/test.sh`.

## Alternatives

- **Two separate jobs:** same result, but the steps are written twice and can drift apart.
- **Running both versions inside `scripts/test.sh`:** needs no workflow edit, but both results land in one check, so a failure on one version is not visible on its own. The CI workflow would also not be what chooses the versions.
- **A new workflow file:** it is under the same protected folder, and duplicates the existing job.

## Acceptance criteria

1. On a pull request, the CI workflow runs `bash scripts/test.sh` on Node 22.
2. On the same pull request, the CI workflow runs `bash scripts/test.sh` on Node 24.
3. The two versions appear as separate checks, each named with its version.
4. A failure on one version does not cancel the run on the other version.

## Risks and rollback

- **Protected path:** nothing is delivered until a maintainer commits the edit. An approved spec and plan alone change nothing.
- **Build with nothing to commit:** if the build runs before that commit, it has no file to change. How zforge treats such a build has not been checked.
- **Required checks:** the check name `test` is replaced by `test (22)` and `test (24)`. If branch protection or a ruleset requires `test`, pull requests will wait for it forever until a maintainer updates the required names.
- **Node 24 may fail:** that is the information the ticket asks for. If `test (24)` is made a required check, such a failure blocks merging.
- **zforge's own tests:** they run on Node 22, so a passing zforge verification says nothing about Node 24. Only the `test (24)` check does.
- **CI time:** each pull request and push to `main` uses roughly twice the runner minutes.
- **Rollback:** revert the commit that edits `ci.yml`, and restore the required check names if they were changed.

## Assumptions

- "Our CI workflow" means `.github/workflows/ci.yml`, not the zforge workflow.
- Testing on both versions includes the existing sandbox deploy step.
- The latest Node 22 and Node 24 releases are wanted, not a fixed patch version.

## Open questions

- Will a maintainer apply the edit to `ci.yml` on this branch? If not, the change can be made in a separate pull request and this one closed.
- Is `test` a required status check today? If so, should both new checks be required, or only `test (22)` until the team moves to Node 24?
