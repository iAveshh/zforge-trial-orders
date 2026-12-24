import type { Route } from '../http/router.js';
import { html, type Html } from '../web/html.js';
import { layout } from '../web/layout.js';
import { addCustomer, listCustomers, readCustomer, type Customer } from './store.js';

function customersPage(customers: Customer[]): Html {
  return layout(
    'Customers',
    html`<div class="table">
        <table>
          <thead>
            <tr>
              <th>Name</th>
              <th>Email</th>
              <th>Address</th>
            </tr>
          </thead>
          <tbody>
            ${customers.map(
              (customer) => html`<tr>
                <td class="name">${customer.name}</td>
                <td>${customer.email}</td>
                <td class="name">
                  ${[customer.addressLine1, customer.addressLine2, customer.city, customer.postcode, customer.country]
                    .filter(Boolean)
                    .join(', ')}
                </td>
              </tr>`,
            )}
          </tbody>
        </table>
      </div>
      <h2>Add a customer</h2>
      <form class="fields" method="post" action="/customers">
        <label>Name <input name="name" required maxlength="200" /></label>
        <label>Email <input name="email" type="email" required maxlength="200" /></label>
        <label>Address line 1 <input name="addressLine1" required maxlength="200" /></label>
        <label>Address line 2 <input name="addressLine2" maxlength="200" /></label>
        <label>City <input name="city" required maxlength="100" /></label>
        <label>Postcode <input name="postcode" required maxlength="20" /></label>
        <label>Country <input name="country" required maxlength="100" /></label>
        <button>Add customer</button>
      </form>`,
  );
}

export const customerRoutes: Route[] = [
  {
    method: 'GET',
    path: '/api/customers',
    handle: async ({ pool }) => ({ json: { customers: await listCustomers(pool) } }),
  },
  {
    method: 'POST',
    path: '/api/customers',
    handle: async ({ pool, fields }) => ({ status: 201, json: await addCustomer(pool, readCustomer(fields)) }),
  },
  {
    method: 'GET',
    path: '/customers',
    handle: async ({ pool }) => ({ page: customersPage(await listCustomers(pool)) }),
  },
  {
    method: 'POST',
    path: '/customers',
    handle: async ({ pool, fields }) => {
      await addCustomer(pool, readCustomer(fields));
      return { redirect: '/customers' };
    },
  },
];
