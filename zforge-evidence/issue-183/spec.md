# Warn about unusually large orders (issue-183, #183)

## Problem
A quantity typed wrong (5,000 boxes in place of 50) looks like any other line on the page of a draft, so it can be placed without anyone noticing.

## Goals
- The page of a draft shows a warning when a quantity is unusually large for that customer: more than 10 times the largest quantity the customer ordered before.
- The warning is seen before the order is placed, and placing stays possible.

## Non-goals
- Blocking an order, or asking for a confirmation before placing it.
- Changes to the JSON API, the order list, e-mails, invoices or the CSV download.
- A setting for the threshold, and any database change.

## Design
The rule:

- The draft quantity is the sum of the draft's lines of one product, so splitting 5,000 over several lines does not avoid the warning.
- The history is the customer's other orders with status `placed` or `shipped`. Drafts and cancelled orders do not count. Returns are not subtracted.
- The largest earlier quantity is the largest sum of one product's lines on one of those orders, whichever the product. It is one number per customer.
- A product on a draft is unusually large when its draft quantity is more than 10 times that number. Exactly 10 times is not.
- A customer with no placed or shipped order has no earlier quantity, and no warning is shown.

The order page shows, for each such product, one warning above the lines table that names the product code, the draft quantity and the largest earlier quantity. Example: "Unusually large quantity of BOX-1: 5000. The largest quantity this customer ordered before is 50." The warning stands out visually (a bordered, coloured block) and is carried by its text, not by colour alone.

The rule is a pure function under `src/orders/`, fed by one query in the order store for the customer's largest earlier quantity. The page route calls it for drafts only, and `orderPage` renders the result. Everyone who may open the draft sees the warning, including a customer account viewing its own draft; the number is derived only from that customer's own orders. Placing is unchanged: no new field, check or error. The README "How it works" list gets one line with the rule.

## Alternatives
- A fixed limit of more than 1,000 pieces, proposed in a comment on this revision: it can also warn a customer with no history, but it is the same for every customer, and the ticket asks for "unusually large for that customer". See Open questions.
- The largest earlier quantity of the same product: catches more mistakes on small-volume products, but needs a second rule for a product never ordered.
- The median of the customer's earlier quantities (the previous draft of this spec): one placed mistake would not raise the limit, but the revision asks for the largest quantity.
- A limit stored per customer or product: needs a migration, pages and someone to maintain it.
- A confirmation step on "Place order": adds friction to a path the ticket says stays open.

## Acceptance criteria
1. The page of a draft shows a warning naming the product code, the draft quantity and the largest earlier quantity when the draft quantity of a product is more than 10 times the largest quantity of one product on one of this customer's placed or shipped orders.
2. No warning is shown when the draft quantity is exactly 10 times that number or less (largest 50: a draft of 500 shows none, a draft of 501 shows one).
3. When the largest earlier quantity is 50, a draft of 5,000 shows the warning.
4. Several draft lines of one product are added up before the comparison, and so are several lines of one product on an earlier order; different products are not added together.
5. The comparison uses the largest earlier quantity over all products, also for a product the customer never ordered.
6. No warning is shown for a customer with no placed or shipped order.
7. Draft and cancelled orders, and other customers' orders, do not change the result.
8. A draft that shows the warning can still be placed with the "Place order" button, with no extra step.
9. The page of an order that is not a draft shows no warning.

## Risks and rollback
- A mistake that was placed raises the limit: after one order of 5,000, a warning needs more than 50,000, so a repeat passes unnoticed.
- One number for all products: a customer who orders 500 of one product is warned about another only above 5,000, even if they usually order 2 of it.
- A customer whose earlier quantities are very small is warned at small quantities (largest 1, warning from 11).
- A mistake below the factor (50 typed as 500) is not warned about.
- The order page of a draft runs one more query over the customer's order lines.
- Rollback: revert the pull request; there is no stored data or migration.

## Assumptions
- The revision holds two different rules. The spec uses "more than 10 times the largest quantity this customer ordered before" until a person decides, because it matches the ticket's "for that customer" and comes from the ticket author.
- "The largest quantity" means over all products, as the sentence names no product.
- A quantity is compared per product on an order (its lines added up), not per line or as the total of the whole order.
- Without any history nothing is unusual, so a new customer's first order gets no warning, even a very large one.
- The warning on the draft page is enough for a large order to stand out; the order list does not mark it.

## Open questions
- Which rule applies? The revision has two: aadarshmishra02 wrote "more than 1,000 pieces", iAveshh wrote "more than 10 times the largest quantity this customer ordered before". Proposed: the 10 times rule alone. With the fixed rule, a customer with no history could be warned, and a customer who regularly orders 2,000 would be warned every time. With the 10 times rule, a first order of 5,000 passes, and a largest of 50 warns from 501. A third choice is both together (warn when either is met). The fixed rule would be compared per product like the 10 times rule, unless the total of the whole order was meant.
