# Security review of issue-30

scan performed: yes. Read the diff against origin/main by hand (`git diff origin/main...HEAD`); `/security-review` was not run.

## What was examined and the result

- Injection (SQL): every new query in `src/returns/store.ts` (`getReturn`, `piecesReturnedBefore`, the changed `returns` queries) and `db/migrations/013_return_condition.sql` uses bound parameters or a fixed identifier. Result: no injection found.
- Injection (HTML): the credit note page is returned by the invoice service, which escapes the title, the customer lines, the descriptions and the dates with `html.escape` (`invoice-service/render.py`). The app returns that HTML as `Html` without re-escaping, the same as the existing invoice page. The new `data-code` attribute on error pages is written through the `html` template in `src/web/layout.ts`. Result: no injection found; relies on the service's escaping, as the invoice page already does.
- Input validation: the print route takes only a numeric id, checked with `Number.isSafeInteger` and `MAX_ID`; malformed ids are 404. `condition` is checked against the two allowed values. In the invoice service, `before`, `title` and `show_shipping` are checked for type and range (`server.py`). Result: no defect found.
- Authorization and authentication: the new route `GET /returns/:id/print` has no authentication check. The app has no authentication on its GET routes in general (pre-existing). The new route exposes the customer's name and address for any return id to anyone who can reach the app. Result: a pre-existing gap that this change extends to a new route; recorded here, not fixed, because the spec does not ask for authentication and the other GET routes behave the same way.
- Secrets in code or logs: no secret, token or environment value in the diff. Errors logged by the invoice client (`askInvoiceService`) hold the service's error text and the local address of the test services only. Result: none found.
- Dependency changes: no change to any package manifest or lock file in the diff. Result: none.
- Unsafe deserialization or command execution: the service answer is parsed as JSON through the existing `askInvoiceService` path and checked for shape. No `eval`, no shell, no `pickle` in the new code. Result: none found.
- Information in error pages: the totals-differ and unavailable pages show fixed messages, not the service's answer or its HTML (tests assert the service HTML is not shown). Result: none found.

## Conclusion

No defect was introduced by this change. The open item is the pre-existing absence of authentication on GET routes, which the new print route follows.
