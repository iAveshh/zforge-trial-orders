# Review: mark products that must stay cold

Result: the change does what the ticket asks. No finding is open. The check after the merge of the storage place change (issue-223) found no clash.

## Spec compliance

- AC1 (a product added without the mark is not cold; `true` and `false` are kept): covered by "stores a product added without the mark as not cold" and "keeps true and false as given".
- AC2 (any other value is refused): covered by "refuses the cold value null and adds nothing", which also covers text and a number.
- AC3 (the product list returns the mark): covered by "returns cold in the list and in the scan answer".
- AC4 (the barcode scan returns the mark): covered by the same test, which checks the scan answer.
- AC5 (the products page shows "Cold" beside cold products only): covered by "shows Cold beside the name of a cold product only, and both marks for a cold product low on stock".
- AC6 (existing products are not cold after the migration): covered by "gives existing products the mark not cold, and a new product not cold when it is left out".
- AC7 (the pickers can read "Cold" on their hand scanners): no test can show this. It is outside this repository and the pickers check it on their scanners.

## Checked against the merged storage place change (issue-223)

- Names: no shared names. The place field and the cold field are separate in the product type, the shared column list, the read step and the insert.
- Numbers: this change's migration is 030, as its spec says. The storage place change uses 026 and the warehouse phone change uses 025. Number 024 is absent; that gap is not a finding.
- Rules: the storage place sort (place, then code, empty places last) does not depend on the cold mark, and the cold mark does not change the order. Both new columns have a default, so existing rows read the empty text or not cold.
- Layout: the products page has the Place column after Name, and "Cold" sits inside the name cell, after the name and before "Low stock". The columns and headers still match.
- Docs: `docs/api.md` keeps the storage place paragraph and adds the cold paragraph after it.

## Found in this run

- Nothing needed a fix. The full suite and the build pass on the present code, including the merged storage place change.

## Open for a person

- The risk tier: the spec says the change is above the low tier, because it adds a database migration and a public API field. This run's tier is low. The tier comes from zforge's classifier, so the human reviewer should check it.
