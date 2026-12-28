# Review of issue-211: download the returns report as CSV

**Result:** all 11 acceptance criteria are met. No defect found that needs a change.

## How it was reviewed

I read the change against the spec, and compared the new file maker with the orders export. The recorded tests and build passed.

## Acceptance criteria

- AC1, the link: present above the table, also when the report is empty. Tested.
- AC2, file name: `returns-report.csv`. Tested.
- AC3, header line: tested.
- AC4, products, order and figures: page and file read the same source and neither reorders it. Tested.
- AC5, amounts: page and file use the same formatting function. Tested.
- AC6 and AC7, line ends and quoting: same options as the orders export. Tested.
- AC8, no returns: header only. Tested.
- AC9 and AC10, customers and signed-out requests: refused. Tested.
- AC11, admin and staff: both can download. Tested.

## Notes, no change needed

- The AC4 test compares the file with fixed expected values, not with the rendered page. The shared source covers the gap.
- The admin half of AC11 is covered by the download test, which signs in as admin.
- No unrelated changes and no unused code.

## Open findings

None.
