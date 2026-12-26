import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { startApp, type TestApp } from './helpers/app.js';
import { CUSTOMER } from './helpers/fixtures.js';

let app: TestApp;
beforeAll(async () => {
  app = await startApp();
});
afterAll(() => app.stop());

async function newCustomer(name: string, country: string): Promise<number> {
  const email = `${name.toLowerCase().replaceAll(' ', '.')}@example.com`;
  const response = await app.post('/api/customers', { ...CUSTOMER, name, email, country });
  expect(response.status).toBe(201);
  return response.json.id;
}

/** The [country, number] cells of the list between its heading and the add form. */
function countryRows(page: string): [string, string][] {
  const section = /<h2>Customers per country<\/h2>([\s\S]*?)<h2>Add a customer<\/h2>/.exec(page)?.[1] ?? '';
  const rows = section.matchAll(/<tr>\s*<td class="name">([^<]*)<\/td>\s*<td class="number">([^<]*)<\/td>\s*<\/tr>/g);
  return [...rows].map((match) => [match[1]!, match[2]!]);
}

describe('customers page, customers per country', () => {
  it('has no heading and no table without customers, and still has the add form', async () => {
    const response = await app.get('/customers');
    expect(response.status).toBe(200);
    expect(response.text).not.toContain('Customers per country');
    expect(response.text).not.toContain('<th>Country</th>');
    expect(response.text).toContain('<form class="fields" method="post" action="/customers">');
  });

  it('lists each country with its number, largest first then by name, below the customers table', async () => {
    // Added first and listed last by name: its spelling must win because of its id.
    await newCustomer('Zed Traders', 'France');
    const spaced = await newCustomer('Abbey Stores', 'france');
    await app.db.pool.query('UPDATE customers SET country = $2 WHERE id = $1', [spaced, '  france ']);
    await newCustomer('Bay Supplies', 'FRANCE');
    await newCustomer('Cove Goods', 'Germany');
    await newCustomer('Dock Works', 'Germany');
    await newCustomer('East Pier', 'austria');
    await newCustomer('Ferry Mart', 'austria');
    await newCustomer('Gull House', 'Chile');
    await newCustomer('Harbour Inn', 'belgium');
    await newCustomer('Isle Shop', '<b>Land</b>');

    const page = (await app.get('/customers')).text;
    expect(countryRows(page)).toEqual([
      ['France', '3'],
      ['austria', '2'],
      ['Germany', '2'],
      ['&lt;b&gt;Land&lt;/b&gt;', '1'],
      ['belgium', '1'],
      ['Chile', '1'],
    ]);
    expect(page).not.toContain('<b>Land</b>');
    expect(page).toContain('<th>Country</th>');
    expect(page.indexOf('<h2>Customers per country</h2>')).toBeGreaterThan(page.indexOf('</table>'));

    const total = countryRows(page).reduce((sum, [, count]) => sum + Number(count), 0);
    expect(total).toBe([...page.matchAll(/href="\/customers\/\d+"/g)].length);
  });
});
