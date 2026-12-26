# End to end checks

Sent to the running app with `review http` and `review burst`, signed in as admin, staff and customer. Orders used: 1 draft, 2 placed, 3 shipped, 4 cancelled, 5 and 6 for the race.

1. Pass. The draft's page has the note form holding the present note; the form post answers 303 to `/orders/1`, and the page shows the new note, escaped. The empty field was not looked at live; a test covers it.
2. Pass. `POST /api/orders/1/note` with spaces around the text answers 200 with the trimmed note.
3. Pass. Orders 2, 3 and 4 answer 409 through the API (staff) and the form (admin); their notes stay `Old`. The code `not_draft` was read on order 2 through the API; the burst shows only the status.
4. Pass. No note form on the pages of orders 2, 3 and 4 (admin), nor on the customer's page of its own draft. The customer's pages of other statuses are covered by a test.
5. Pass. A note of spaces only gives an empty note. The empty text is covered by a test.
6. Pass. A missing note, a number, a NUL character and 501 characters each answer 400 `invalid_input`; the note is unchanged.
7. Pass. 500 characters with CRLF line breaks answer 200, stored with LF.
8. Pass. The customer gets 403 `not_allowed` on both routes for its own draft; staff get 404 `not_found` for order 999999 through the API. The form's 404 is covered by a test.

Load: 80 simultaneous note changes on one draft all answered 200. 80 mixed note, line, place and cancel requests on two drafts gave only 200, 201 and 409.

Not checked: the look of the form in a browser. The screenshot command sends no session, so `review-e2e-1.png` does not show the signed-in order page; the form was read as HTML.
