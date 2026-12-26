# Warn about unusually large orders (issue-183, #183)

## Problem
A quantity typed wrong (5,000 boxes in place of 50) looks like any other line on the page of a draft, so it can be placed without anyone noticing.

## Goals
- The page of a draft shows a warning when a quantity is unusually large for that customer.
- The warning is seen before the order is placed, and placing stays possible.

## Non-goals
- Blocking an order, or asking for a confirmation before placing it.
- Changes to the JSON API, the order list, e-mails, invoices or the CSV download.
- A setting for the threshold, and any database change.

## Design
The rule, per product on a draft:

- The draft quantity is the sum of the draft's lines of that product, so splitting 5,000 over several lines does not avoid the warning.
- The history is the customer's other orders with status `placed` or `shipped`. Drafts and cancelled orders do not count. Returns are not subtracted.
- A past quantity is likewise the sum of one product's lines on one order.
- The usual quantity is the median of the customer's past quantities of that product. With an even number of them it is the lower of the two middle values, so it is always a quantity the customer really ordered. One earlier mistake among ordinary orders therefore does not become "usual".
- If the customer never ordered the product, the usual quantity is the same median over all past quantities of all products.
- The quantity is unusually large when it is more than 5 times the usual quantity. Exactly 5 times is not.
- A customer with no placed or shipped order has no usual quantity, and no warning is shown.

The order page shows, for each such product, one warning above the lines table that names the product code, the draft quantity and the usual quantity, and says whether the usual quantity is for this product or for all products. Example: "Unusually large quantity of BOX-1: 5000. This customer usually orders 50 of it." The warning stands out visually (a bordered, coloured block) and is carried by its text, not by colour alone.

The rule is a pure function under `src/orders/`, fed by one query in the order store for the customer's past quantities. The page route calls it for drafts only, and `orderPage` renders the result. Everyone who may open the draft sees the warning, including a customer account viewing its own draft; it is derived only from that customer's own orders. Placing is unchanged: no new field, check or error. The README "How it works" list gets one line with the rule.

## Alternatives
- The largest past quantity as the usual one: a single mistake that was placed (such as the 5,000 boxes) would hide every later repeat of it.
- The average past quantity: one very large past order raises it a lot.
- A fixed limit for everyone (for example over 1,000 pieces): simpler, but the ticket asks for "unusually large for that customer".
- A limit stored per customer or product: needs a migration, pages and someone to maintain it.
- A confirmation step on "Place order": adds friction to a path the ticket says stays open.

## Acceptance criteria
1. The page of a draft shows a warning naming the product code, the draft quantity and the usual quantity when the draft quantity of a product is more than 5 times the median of this customer's quantities of it on placed and shipped orders (the lower middle value for an even number).
2. No warning is shown when the draft quantity is 5 times that median or less.
3. With past orders of 50, 50 and 5,000 of a product, a draft of 5,000 of it shows the warning with 50 as the usual quantity.
4. Several draft lines of one product are added up before the comparison, and so are several lines of one product on a past order.
5. For a product the customer has no placed or shipped order of, the comparison is with the median over all products of the customer's placed and shipped orders, and the warning says so.
6. No warning is shown for a customer with no placed or shipped order.
7. Draft and cancelled orders, and other customers' orders, do not change the result.
8. A draft that shows the warning can still be placed with the "Place order" button, with no extra step.
9. The page of an order that is not a draft shows no warning.

## Risks and rollback
- The factor 5 is a judgement: it can miss a smaller mistake (50 typed as 200) or warn about a real large order. Placing is never affected, and the factor is one constant.
- A customer whose usual quantity is very small is warned at small quantities (usual 1, warning from 6).
- With little history a past mistake can still be the usual quantity (a single past order of 5,000 hides a repeat).
- A customer who alternates small and very large orders may be warned about a real large one.
- Quantities of different products are not comparable, so the fallback over all products can miss a mistake or warn needlessly.
- The order page of a draft runs one more query over the customer's order lines.
- Rollback: revert the pull request; there is no stored data or migration.

## Assumptions
- "Unusually large" is decided from the customer's own history: more than 5 times the usual quantity.
- Without any history nothing is unusual, so a new customer's first order gets no warning, even a very large one.
- The warning on the draft page is enough for a large order to stand out; the order list does not mark it.

## Open questions
- Is "more than 5 times the customer's usual quantity" the right threshold? Proposed: yes.
- Should a customer with no order history be warned, for example above a fixed quantity? Proposed: no, so a first order of 5,000 passes without a warning.
