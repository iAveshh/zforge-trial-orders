# Log each failed payment

## Why

When a payment fails, support finds nothing in the log and has to ask the customer.

## What changed

Planned: each declined or failed payment writes one plain line starting with `payment failed`, with the invoice number, order id, customer id, amount in cents, the provider's status and reference. Successful payments write nothing, and the card token is never logged.

## How verified

Not built yet. Plan: tests for declined, error, a provider call that throws (with an injected provider) and success, checking the line's content and count; then the full test script and build.

## Risk and rollback

Adds logging and one read to the payment path. No migration or configuration change. Revert the pull request to roll back.

## Out of scope

A page for support, logging of refunds or successful payments, and log storage or alerting.
