# End to end checks

Sent to the running app with `review http` and `review burst`, signed in as admin, staff and customer. Orders used: 1 draft, 2 placed, 3 shipped, 4 cancelled, 5 and 6 for the race.

1. Pass. The draft's page has the note form holding the present note; the form post answers 303 to `/orders/1`, and the page shows the new note, escaped. The empty field was not looked at live; a test covers it.
2. Pass. `POST /api/orders/1/note` with spaces around the text answers 200 with the trimmed note.
3. Pass. Orders 2 and 3 through the API (staff) and order 4 through the form (admin) answer 409 `not_draft`; their notes stay `Old`. A test covers the other combinations.
4. Pass. No note form on the pages of orders 2, 3 and 4 (admin), nor on the customer's page of its own draft. The customer's pages of other statuses are covered by a test.
5. Pass. A note of spaces only gives an empty note. The empty text is covered by a test.
6. Pass. A missing note, a number, a NUL character and 501 characters each answer 400 `invalid_input`; the note is unchanged.
7. Pass. 500 characters with CRLF line breaks answer 200, returned with LF.
8. Pass. The customer gets 403 `not_allowed` on both routes for its own draft; staff get 404 `not_found` for order 999999 through the API. The form's 404 is covered by a test.

Load: 80 simultaneous note changes on one draft all answered 200. 90 mixed note, remove-line, place and cancel requests on two drafts gave only 200 and 409: order 5 ended placed with its new note and both lines, order 6 ended cancelled with its old note.

Merged changes: removing a line (issue-182) and the note form are both on the draft's page and share the order row lock and the code `not_draft`; no clash found. The weight display (issue-187) touches the products page only.

Not checked: the look of the form in a browser. No screenshot was taken, because the screenshot command has no option to send a session; the pages were read as HTML.
