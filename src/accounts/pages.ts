import { html, type Html } from '../web/html.js';
import { layout } from '../web/layout.js';
import type { AccountRow } from './store.js';

/** The sign-in form. Plain HTML, no script. A failed sign-in is answered by the error page. */
export function signInPage(): Html {
  return layout(
    'Sign in',
    html`<form class="fields" method="post" action="/sign-in">
      <label>Email <input name="email" type="email" autocomplete="username" required /></label>
      <label>Password <input name="password" type="password" autocomplete="current-password" required /></label>
      <button type="submit">Sign in</button>
    </form>`,
  );
}

/**
 * The accounts of the admin page: every account with its role, customer and on or off state. No password hash.
 * The viewer's own row has no switch form: the service refuses an admin who switches their own account on or off.
 */
export function adminAccountsPage(accounts: AccountRow[], viewerId: number): Html {
  return layout(
    'Accounts',
    html`<div class="table">
        <table>
          <thead>
            <tr>
              <th>Email</th>
              <th>Role</th>
              <th class="number">Customer</th>
              <th>State</th>
              <th>Switch</th>
            </tr>
          </thead>
          <tbody>
            ${accounts.map(
              (account) => html`<tr>
                <td class="name">${account.email}</td>
                <td>${account.role}</td>
                <td class="number">${account.customerId ?? ''}</td>
                <td>${account.active ? 'On' : 'Off'}</td>
                <td>
                  ${account.id === viewerId
                    ? ''
                    : html`<form method="post" action="/admin/accounts/${account.id}/active">
                        <button name="active" value="${account.active ? 'off' : 'on'}" type="submit">
                          ${account.active ? 'Switch off' : 'Switch on'}
                        </button>
                      </form>`}
                </td>
              </tr>`,
            )}
          </tbody>
        </table>
      </div>
      <h2>Add an account</h2>
      <form class="fields" method="post" action="/admin/accounts">
        <label>Email <input name="email" type="email" autocomplete="off" required maxlength="254" /></label>
        <label>Password <input name="password" type="password" autocomplete="new-password" required maxlength="1024" /></label>
        <label>Role
          <select name="role" required>
            <option value="admin">admin</option>
            <option value="staff">staff</option>
            <option value="customer">customer</option>
          </select>
        </label>
        <label>Customer id (customer accounts only) <input name="customerId" inputmode="numeric" /></label>
        <button type="submit">Add account</button>
      </form>`,
  );
}
