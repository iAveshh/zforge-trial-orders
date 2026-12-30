import { invalid, notFound } from '../http/errors.js';
import { formWhole, MAX_ID, readText, readWhole } from '../http/input.js';
import type { Route } from '../http/router.js';
import { listOrdersOfCustomer, newestOrderByCustomer, type OrderSummary } from '../orders/store.js';
import { listPriceListNames } from '../price-lists/store.js';
import { shortCode } from '../shared/text.js';
import { html, type Html } from '../web/html.js';
import { layout } from '../web/layout.js';
import { countByCountry } from './countries.js';
import {
  addCustomer,
  findCustomer,
  findCustomerNote,
  listCustomers,
  readCustomer,
  readPriceListId,
  setCustomerNote,
  setCustomerPriceList,
  type Customer,
  type CustomerSort,
} from './store.js';

const day = (date: Date) => date.toISOString().slice(0, 10);

const addressOf = (customer: Customer) =>
  [customer.addressLine1, customer.addressLine2, customer.city, customer.postcode, customer.country]
    .filter(Boolean)
    .join(', ');

/** The sort of the list from the query string. One value `city` only; anything else means name. */
function parseCustomerSort(query: URLSearchParams): CustomerSort {
  const values = query.getAll('sort');
  return values.length === 1 && values[0] === 'city' ? 'city' : 'name';
}

function countryTable(customers: Customer[]): Html | '' {
  if (customers.length === 0) return '';
  return html`<h2>Customers per country</h2>
    <div class="table">
      <table>
        <thead>
          <tr>
            <th>Country</th>
            <th class="number">Customers</th>
          </tr>
        </thead>
        <tbody>
          ${countByCountry(customers).map(
            (count) => html`<tr>
              <td class="name">${count.country}</td>
              <td class="number">${count.customers}</td>
            </tr>`,
          )}
        </tbody>
      </table>
    </div>`;
}

function customersPage(customers: Customer[], lastOrders: Awaited<ReturnType<typeof newestOrderByCustomer>>): Html {
  const count = customers.length === 1 ? '1 customer' : `${customers.length} customers`;
  return layout(
    'Customers',
    html`<p class="count">${count}</p>
      <div class="table">
        <table>
          <thead>
            <tr>
              <th>Name</th>
              <th>Short</th>
              <th>Email</th>
              <th>Phone</th>
              <th>Address</th>
              <th><a href="/customers?sort=city">City</a></th>
              <th>Last order</th>
            </tr>
          </thead>
          <tbody>
            ${customers.map((customer) => {
              const last = lastOrders.get(customer.id);
              return html`<tr>
                <td class="name"><a href="/customers/${customer.id}">${customer.name}</a></td>
                <td class="short">${shortCode(customer.name)}</td>
                <td>${customer.email}</td>
                <td class="phone">${customer.phone}</td>
                <td class="name">${addressOf(customer)}</td>
                <td class="name city">${customer.city}</td>
                <td class="last-order">${last ? html`<a href="/orders/${last.id}">${day(last.createdAt)}</a>` : 'none'}</td>
              </tr>`;
            })}
          </tbody>
        </table>
      </div>
      ${countryTable(customers)}
      <h2>Add a customer</h2>
      <form class="fields" method="post" action="/customers">
        <label>Name <input name="name" required maxlength="200" /></label>
        <label>Email <input name="email" type="email" required maxlength="200" /></label>
        <label>Phone <input name="phone" maxlength="40" /></label>
        <label>Address line 1 <input name="addressLine1" required maxlength="200" /></label>
        <label>Address line 2 <input name="addressLine2" maxlength="200" /></label>
        <label>City <input name="city" required maxlength="100" /></label>
        <label>Postcode <input name="postcode" required maxlength="20" /></label>
        <label>Country <input name="country" required maxlength="100" /></label>
        <button>Add customer</button>
      </form>`,
  );
}

/** The form takes the list id; an empty choice removes the list. */
function readFormPriceList(fields: { priceListId?: unknown }): number | null {
  if (!('priceListId' in fields)) throw invalid('Price list is required; send an empty value for none');
  const text = String(fields.priceListId ?? '').trim();
  if (text === '') return null;
  return readWhole({ priceListId: formWhole(text) }, 'priceListId', 'Price list', { min: 1, max: MAX_ID });
}

function customerPage(
  customer: Customer,
  orders: OrderSummary[],
  lists: { id: number; name: string }[],
  note: string,
): Html {
  return layout(
    'Customer',
    html`<dl>
        <dt>Name</dt>
        <dd>${customer.name}</dd>
        <dt>Email</dt>
        <dd>${customer.email}</dd>
        <dt>Address</dt>
        <dd>${addressOf(customer)}</dd>
      </dl>
      <h2>Note</h2>
      <p>${note === '' ? 'No note' : note}</p>
      <form class="fields" method="post" action="/customers/${customer.id}/note">
        <label>Note <input name="note" maxlength="500" value="${note}" /></label>
        <button>Save note</button>
      </form>
      <h2>Price list</h2>
      <form class="fields" method="post" action="/customers/${customer.id}/price-list">
        <label>Price list
          <select name="priceListId">
            <option value=""${customer.priceListId === null ? ' selected' : ''}>No price list</option>
            ${lists.map(
              (list) =>
                html`<option value="${list.id}"${list.id === customer.priceListId ? ' selected' : ''}>${list.name}</option>`,
            )}
          </select>
        </label>
        <button>Save price list</button>
      </form>
      <h2>Orders</h2>
      ${orders.length === 0
        ? html`<p>This customer has no orders.</p>`
        : html`<div class="table">
            <table>
              <thead>
                <tr>
                  <th>Order</th>
                  <th>Status</th>
                  <th>Created</th>
                  <th>Delivery</th>
                </tr>
              </thead>
              <tbody>
                ${orders.map(
                  (order) => html`<tr>
                    <td><a href="/orders/${order.id}">#${order.id}</a></td>
                    <td>${order.status}</td>
                    <td>${day(order.createdAt)}</td>
                    <td>${order.deliveryDate}</td>
                  </tr>`,
                )}
              </tbody>
            </table>
          </div>`}`,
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
    method: 'POST',
    path: '/api/customers/:id/price-list',
    handle: async ({ pool, id, fields }) => ({ json: await setCustomerPriceList(pool, id, readPriceListId(fields)) }),
  },
  {
    method: 'POST',
    path: '/customers/:id/price-list',
    handle: async ({ pool, id, fields }) => {
      await setCustomerPriceList(pool, id, readFormPriceList(fields));
      return { redirect: `/customers/${id}` };
    },
  },
  {
    method: 'GET',
    path: '/customers',
    handle: async ({ pool, query }) => {
      const [customers, lastOrders] = await Promise.all([
        listCustomers(pool, parseCustomerSort(query)),
        newestOrderByCustomer(pool),
      ]);
      return { page: customersPage(customers, lastOrders) };
    },
  },
  {
    method: 'GET',
    path: '/customers/:id',
    handle: async ({ pool, id }) => {
      const [customer, orders, lists, note] = await Promise.all([
        findCustomer(pool, id),
        listOrdersOfCustomer(pool, id),
        listPriceListNames(pool),
        findCustomerNote(pool, id),
      ]);
      if (!customer) throw notFound('Customer');
      return { page: customerPage(customer, orders, lists, note) };
    },
  },
  {
    method: 'POST',
    path: '/customers/:id/note',
    handle: async ({ pool, id, fields }) => {
      await setCustomerNote(pool, id, readText(fields, 'note', 'Note', { max: 500, optional: true }));
      return { redirect: `/customers/${id}` };
    },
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
