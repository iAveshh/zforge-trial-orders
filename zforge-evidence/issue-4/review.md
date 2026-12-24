# Review: issue-4 (product search), verify stage

Scope: the diff of the PR branch against `main`, reviewed against `zforge-evidence/issue-4/spec.md`, criteria 1 to 11. Changed files are listed in `zforge-work/changed-files.txt`. Branch head after this stage: b36c0ae.

## Spec compliance

Each criterion is covered by a test in `test/products-search.test.ts` (see `How verified` in `pr.md`). The tests ran in this stage and passed; the store and API tests of this change are the 22 search tests (the full run also includes tests from `main`). Not checked by the tests: the browser Search click (criterion 11), and the screenshot for criterion 4, which was taken in an earlier stage on an earlier commit, not on the current head.

## Correctness

- SQL: the search text is the bound parameter `$1`; `strpos` on `lower()` is a plain substring test, so `%` and `_` have no wildcard meaning.
- Empty text takes the unchanged query.
- The page escapes the search value through the `html` template; the markup tests cover it.
- Error paths: over-length or NUL text gives a 400 with the message on the page and `invalid_input` on the API.
- `src/app.ts` parses the query by index rather than `new URL(...)`, because `new URL` throws on a path such as `//` outside the `try` block; the test "answers a request whose path starts with two slashes" covers it.

## Code review (`/code-review`, medium effort, this stage)

The review returned two findings.

1. Interpretation for the approver, not a fixed defect: a raw `+` in an API URL is read as a space (form encoding), so `GET /api/products?q=CLIP+10` does not find a product whose code is `CLIP+10`. Criterion 7 says each character of `q` is matched literally, and the spec does not settle how a raw `+` in a URL should be read. Changing the decoding would break the browser form, which sends a typed space as `+`. What changed in 006c98f: `docs/api.md` now says a literal plus is sent as `%2B`, and the test "matches a plus sign only when it is sent as %2B" checks that `q=%2B10` finds `CLIP+10`. In b36c0ae a second assertion, `q=P+10` returning nothing, was removed: it passed only because the raw `+` is read as a space, so it locked in the behaviour in question. The raw `+` behaviour itself is unchanged. The approver should decide whether that is acceptable for criterion 7 or whether the API should read `+` literally.
2. Nit, open: after adding a product on the page, the POST redirects to plain `/products`, so the active search is dropped. This is a behaviour choice outside criteria 1 to 11. Left open for a person to decide.

## Simplify pass (inline, this stage)

The `/simplify` skill was invoked in this stage, but its four-sub-agent pass was not launched. The review was done inline instead, against the skill's four angles, because the change is small (about 35 changed source lines). The skill's own instruction is to apply fixes; this inline pass applied none, since no finding needed a change. Reviewed the diff for reuse, simplification, efficiency and altitude. No finding needs a change: the query text reuses `readText` and the existing `COLUMNS` pattern, `listProducts` has one query with an optional `WHERE`, the new query adds no I/O, and the `query` field on `Context` is the one general mechanism. No code was changed by this pass. The earlier single-query change in `listProducts` (b5a38d4) is kept.

## Open findings

- Interpretation (item 1 above): whether a raw `+` in `q` should match a literal plus on the API.
- Nit: the POST redirect drops the search (item 2 above).
- Nit: `strpos` cannot use an index and scans every row. Correct at the current catalogue size; no index was added by design.
