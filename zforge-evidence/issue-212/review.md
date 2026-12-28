# Review of issue-212

Result: the change meets all five acceptance criteria. No open findings.

## What was checked
- Read the diff of the page, the new test and the README against the spec and the plan.
- The number is the length of the list the table shows. The list query has no limit or filter.
- One customer gives the singular. Zero and several give the plural.
- The sort by city shows the same number.
- The overview page and the customers API code are not touched.
- The paragraph uses the same style as the products page.
- No unused code and no unrelated changes.

## Tests
The recorded test and build run passed. The new test covers zero, one, two and twelve customers, sorted both ways. A second test guards the overview and the API.

## Findings
None.

## Notes, no action needed
- If search or paging is added to this page later, the number must come from the total. The spec already says so.
- Nobody looked at the page in a browser.
