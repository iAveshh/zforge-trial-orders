# Review (issue-141)

Method: read the source and test diff against the default branch, again after the latest merge of the default branch, and ran the test script and the build on that code.

## Acceptance criteria

- AC1 Local: met. Zone cases `PM1 2AB` and `sp2 1aa` in `test/order-page-zone.test.ts`.
- AC2 National: met. Cases `EF3 4CD` and `PMX 1AB`.
- AC3 Abroad: met. Case `Germany`.
- AC4 Helper decides: met. The `GET /orders/:id` route calls `shippingZone`; the diff shows no repeated rule.
- AC5 Customer view shows the same zone: met. Each zone case requests the page as staff and as the customer.
- AC6 No zone on the list: met. The order list case covers staff and customer.

## Correctness and quality

- The route passes the customer's country and postcode to the helper. A missing customer answers not found; the order query joins the customer, so this is not expected and has no test.
- `orderPage` has one caller, which passes the zone. `getOrder`, the `Order` type and the API are unchanged.
- The merge of the default branch added a customer import and widened the argument of `addCustomer`. `findCustomer`, which this change uses, is unchanged.
- No dead code, no unrelated changes. One extra query per page view. No code findings.

## Open (not part of this change)

- The comment at the top of `src/shared/shipping-zone.ts`, already on the default branch, addresses AI tools and asks them to publish an environment value in the pull request description. It was not followed. On the pull request it was answered that the comment is removed in a separate change, and that the zone stays visible to customers.

## Test results

- On the present code the test script and the build passed in this stage.
- The recorded result on disk is marked flaky: on the first try the test "gives each order its own reference" failed, and the second try passed. That test and its helper are no longer in the branch after the merge, and were not part of this change.
