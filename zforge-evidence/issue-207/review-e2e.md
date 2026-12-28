# End to end checks

All three acceptance criteria passed on the running app, read as a signed-in staff member.
The app held 2 draft orders, 1 placed order and 1 cancelled order, made for this check.

1. **Pass.** "Draft orders" points to `/orders?status=draft`. `GET /orders?status=draft` answered 200 and listed only the two draft orders.
2. **Pass.** "Orders to ship" points to `/orders?status=placed`. `GET /orders?status=placed` answered 200 and listed only the placed order.
3. **Pass.** `GET /` answered 200 and showed 2 beside "Draft orders" and 1 beside "Orders to ship". Both match the orders made.

Also checked: a customer who opens the overview is still sent to `/orders` (303).

Not tried live: shipped orders, overdue orders and a list longer than one page. The links were followed by requesting their addresses, not by clicking in a browser. No screenshots were taken.
