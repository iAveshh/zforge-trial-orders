# Send orders to the old accounting system (issue-137, #137)

**Not ready to approve.** The ticket relies on an existing connection that the repository does not have. The first open question has to be answered, and this spec revised, before anything is planned or built.

## Problem

The bookkeeper types each shipped order into the old accounting system by hand.

The ticket asks for the orders to go "over the connection we already use for the invoices". The only invoice connection in the repository is `askInvoiceService` in `src/invoices/service.ts`: an HTTP POST to `/invoices` on `http://127.0.0.1:<INVOICE_PORT>`. It reaches this application's own Python service (`invoice-service/server.py`), which works out totals, returns a printable page, and stores and forwards nothing. It cannot reach an accounting system. No file, document or setting in the repository names an accounting system, its address, its data format or its sign-in.

## Goals

- Each evening, shipped orders that have not been sent yet reach the old accounting system without anyone typing them.
- An order that was sent is not sent again.
- The overview shows when orders were last sent.

## Non-goals

- Payments.
- Sending invoices, credit notes, returns or refunds as records of their own.
- Sending orders that were shipped before the start date; those are taken to have been typed in by hand.
- Reading anything back from the accounting system, or correcting an order already sent.
- A button that sends at once, or a page listing what was sent.

## Design

Repository type: a TypeScript HTTP application with a Postgres database and a small Python invoice service. The change is in the TypeScript application and one migration.

### The connection (blocked)

How an order gets to the accounting system (protocol, address, format, sign-in, what counts as accepted) is **not designed**, because nothing states it. The parts below do not depend on it. They call one function, "deliver this order", which answers *accepted*, *not accepted* or *unknown*. The invoice service is not changed.

### What is kept

A new migration (`db/migrations/021_…`) adds a table with at most one row per order: the order, its state (`sending`, `sent` or `unconfirmed`) and the time it was accepted. An order with no row is still to be sent. Nothing is added to the `orders` table.

### A run

1. It selects shipped orders whose `shipments.shipped_at` is on or after the start date and which have no row.
2. For each, it writes the row as `sending` **before** delivering, so that two runs cannot both take the order.
3. *Accepted*: the row becomes `sent` with the time. *Not accepted* (certain: the system could not be reached, or it refused): the row is removed, and the next run tries again. *Unknown* (the answer was lost, or the application stopped mid-send): the row is `unconfirmed` and is **not** sent again by itself. A `sending` row left by an earlier run counts as `unconfirmed`.
4. One order failing does not stop the others.

### When it runs

An in-process timer, started by `src/server.ts` (not by `createApp`, so tests start no timer) and stopped on shutdown before the database pool closes; a send in progress is finished or left as `unconfirmed`. It runs once a day at a set time in the server's time zone. A start of the application after that time also starts a run, which is harmless because only unsent orders are selected; otherwise the next evening picks the orders up. A database lock keeps two runs from overlapping.

### Settings

- A start date. With no start date or no connection settings, nothing is sent and the application behaves as today.
- A send time, 20:00 unless set.
- The connection settings, named once the connection is known. Secrets come from the environment and are never logged.

### What is sent

Proposed, to be matched to what the system accepts: order number, shipping date, customer name and address, each line (product code and name, quantity, unit price, tax rate), shipping, net, tax and total, and the invoice number if there is one. An invoiced order carries the amounts saved with its invoice; another carries the amounts the application's existing total calculation gives.

Because an order is sent once, an order invoiced after it was sent never gets its invoice number into the accounting system. If the system needs the number, sending would have to wait for the invoice (open question 4).

### Overview

`src/web/overview.ts` gets "Orders last sent": the latest accepted time, or "Never". A run that gets nothing accepted does not move it. It also shows how many shipped orders since the start date are not sent yet, so that an order the system refuses every evening does not stay unnoticed. Each `unconfirmed` order is listed by number with two buttons, for staff and admins, to use after looking in the accounting system: "It arrived" marks it `sent` (without moving "Orders last sent"), and "Send again" removes its row so that the next run delivers it. Customer accounts are already sent away from the overview and are refused both actions.

The settings and behaviour are added to `README.md`.

## Alternatives

- Add a forwarding endpoint to the Python invoice service: rejected for now. It reads "the connection we already use" as something it is not, and the accounting system's side would still be unknown.
- Guess a generic JSON POST to a configurable address: rejected. The tests would pass against a fake while real orders still could not be delivered.
- Let the bookkeeper download a file and import it (the CSV export exists at `/api/orders.csv`): does not meet "get there by themselves", and that file has no lines. Worth considering if the old system can only import files.
- A system cron job or a new command instead of an in-process timer: rejected; the project has no scheduler, and the timer needs no extra setup on the server.
- Mark an order only after it is accepted, and resend on any doubt: rejected; a lost answer would put the same order in the books twice. If the system refuses a repeated order number, this becomes safe and `unconfirmed` is not needed.

## Acceptance criteria

1. With the connection configured, at the send time every shipped order that was shipped on or after the start date and has not been sent is delivered to the accounting system, including those shipped that day before the send time. The exact wire format is to be added when the connection is known.
2. An order the accounting system accepted is not delivered again, by a later run, after a restart, or by two runs at once.
3. An order that was certainly not accepted is delivered by the next run, and the other orders of the same run are still delivered.
4. An order whose outcome is unknown is not delivered again automatically, and the overview shows its number as unconfirmed. Staff or an admin can mark it as arrived, after which it is never delivered, or ask for it to be sent again, after which the next run delivers it; a customer account can do neither.
5. Orders shipped before the start date, and orders not shipped, are never delivered.
6. An order shipped after a day's run, or on a day without a run, is delivered by a later run.
7. The overview shows the time of the latest accepted delivery, or "Never" when there is none; a failed run leaves it unchanged. It also shows the number of shipped orders since the start date that are not sent.
8. Without a start date or connection settings, nothing is delivered.
9. `bash scripts/test.sh` passes and `npm run build` succeeds.

## Risks and rollback

- **The missing connection** is the main risk: AC1 cannot be met or tested against the real system until it is described.
- **Higher than medium risk.** Customer names, addresses and order amounts would leave the application, and entries made in the books cannot be undone by this application. Adding the label `risk:high` is recommended.
- **Double entries:** a lost answer is handled by holding the order (AC4). The cost is that a person has to check it; if it turns out not to have arrived, it has to be typed in by hand, as today.
- **Wrong start date:** too early a date sends orders already typed in; too late a date leaves a gap. The person who switches sending on has to agree the date with the bookkeeper.
- **Time zone:** "that day" and the send time follow the server's time zone, which may not be the wholesaler's.
- **Rollback:** remove the connection settings to stop sending. If the code is reverted, keep the migration file and its table: startup fails when an applied migration is missing (`src/db/migrate.ts`), and without the record, switching sending on again would repeat orders.
- The ticket text contains no instructions aimed at the agent.

## Assumptions

- "Sent" means the accounting system accepted the order.
- Evening is 20:00 server time unless set otherwise.
- "All orders shipped that day" also covers earlier days that could not be sent, from the start date on.
- One order per delivery, so that each order's outcome is known. A system that only takes a daily batch would change this.

## Open questions

1. **Blocking:** what is the old accounting system and how does it receive data (API, file in a folder, something else)? Which connection is meant by "the one we already use for the invoices", given that the repository only has the local invoice service? Where is the description of its address and format?
2. How does it sign in callers? (Name the kind only; no passwords or keys in the issue.)
3. Does it refuse an order number it already has?
4. Which fields does it need, and are customer names and addresses among them? Does it need the invoice number, and if so should an order wait until it is invoiced?
5. What time is "evening", and in which time zone?
6. From which date should orders be sent?
