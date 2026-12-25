import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { startApp, type TestApp } from './helpers/app.js';
import { WIDGET } from './helpers/fixtures.js';

let app: TestApp;
let productId: number;
beforeAll(async () => {
  app = await startApp();
  productId = (await app.post('/api/products', { ...WIDGET, code: 'PAGE-1', priceCents: 1250 })).json.id;
  await app.post('/api/products', { ...WIDGET, code: 'PAGE-2', name: 'Plain gadget', priceCents: 800 });
});
afterAll(() => app.stop());

async function createList(name: string): Promise<{ id: number; name: string }> {
  return (await app.post('/api/price-lists', { name })).json;
}

describe('price list page', () => {
  it('lists each price list as a link, with a form to add one', async () => {
    const trade = await createList('Trade Page');
    const response = await app.get('/price-lists');
    expect(response.status).toBe(200);
    expect(response.type).toContain('text/html');
    expect(response.text).toContain('Trade Page');
    expect(response.text).toContain(`href="/price-lists/${trade.id}"`);
    expect(response.text).toContain('<form class="fields" method="post" action="/price-lists">');
  });

  it('escapes the name of a list', async () => {
    await createList('<b>Bold</b> list');
    const response = await app.get('/price-lists');
    expect(response.text).toContain('&lt;b&gt;Bold&lt;/b&gt; list');
    expect(response.text).not.toContain('<b>Bold</b> list');
  });

  it('links to the price lists from the navigation of every page', async () => {
    expect((await app.get('/price-lists')).text).toContain('href="/price-lists"');
    expect((await app.get('/customers')).text).toContain('href="/price-lists"');
  });
});

describe('price list count', () => {
  it('says how many price lists there are, between the heading and the table', async () => {
    await createList('Count A');
    await createList('Count B');
    const total = (await app.get('/api/price-lists')).json.priceLists.length;
    const response = await app.get('/price-lists');
    expect(response.text).toContain(`<p>${total} price lists</p>`);
    expect(response.text.indexOf(`<p>${total} price lists</p>`)).toBeLessThan(response.text.indexOf('<table>'));
  });

  it('counts one row in the table for each price list', async () => {
    await createList('Rows');
    const total = (await app.get('/api/price-lists')).json.priceLists.length;
    const response = await app.get('/price-lists');
    const rows = response.text.split('<tbody>')[1].split('</tbody>')[0].split('<tr>').length - 1;
    expect(rows).toBe(total);
  });
});

describe('price list count with zero or one list', () => {
  it('says there are 0 price lists and shows no table when there are none', async () => {
    const own = await startApp();
    try {
      const response = await own.get('/price-lists');
      expect(response.text).toContain('<p>0 price lists</p>');
      expect(response.text).toContain('There are no price lists yet.');
      expect(response.text).not.toContain('<table>');
      expect((await own.get('/api/price-lists')).json.priceLists).toHaveLength(0);
    } finally {
      await own.stop();
    }
  });

  it('says 1 price list, not 1 price lists, when there is one', async () => {
    const own = await startApp();
    try {
      await own.form('/price-lists', { name: 'Only One' });
      const response = await own.get('/price-lists');
      expect(response.text).toContain('<p>1 price list</p>');
      expect(response.text).not.toContain('1 price lists');
      expect((await own.get('/api/price-lists')).json.priceLists).toHaveLength(1);
      expect(response.text).toContain('<table>');
    } finally {
      await own.stop();
    }
  });
});

describe('adding a price list from the form', () => {
  it('adds the list and goes back to the price lists', async () => {
    const response = await app.form('/price-lists', { name: 'Trade Form' });
    expect(response.status).toBe(303);
    expect(response.location).toBe('/price-lists');
    const lists = (await app.get('/api/price-lists')).json.priceLists;
    expect(lists.some((list: { name: string }) => list.name === 'Trade Form')).toBe(true);
  });

  it('shows the error page for a name another list has, and adds nothing', async () => {
    const before = (await app.get('/api/price-lists')).json.priceLists.length;
    const response = await app.form('/price-lists', { name: ' trade form ' });
    expect(response.status).toBe(409);
    expect(response.text).toContain('Another price list already has the name.');
    expect((await app.get('/api/price-lists')).json.priceLists).toHaveLength(before);
  });

  it('shows an error page for a blank name, and adds nothing', async () => {
    const before = (await app.get('/api/price-lists')).json.priceLists.length;
    const response = await app.form('/price-lists', { name: '   ' });
    expect(response.status).toBe(400);
    expect(response.text).toContain('Name is required');
    expect((await app.get('/api/price-lists')).json.priceLists).toHaveLength(before);
  });

  it('refuses a form sent from another site', async () => {
    const response = await fetch(`${app.base}/price-lists`, {
      method: 'POST',
      headers: { origin: 'https://elsewhere.example.com', 'content-type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({ name: 'Foreign Form' }),
      redirect: 'manual',
    });
    expect(response.status).toBe(403);
    expect(await response.text()).toContain('The request came from another site');
  });
});

async function storedPrices(listId: number): Promise<{ productId: number; priceCents: number }[]> {
  const lists = (await app.get('/api/price-lists')).json.priceLists as { id: number; prices: [] }[];
  return lists.find((list) => list.id === listId)!.prices;
}

describe('setting a price from the detail page', () => {
  it('sets the price in money and goes back to the list', async () => {
    const list = await createList('Set By Form');
    const response = await app.form(`/price-lists/${list.id}/prices`, { productId: String(productId), price: '5.90' });
    expect(response.status).toBe(303);
    expect(response.location).toBe(`/price-lists/${list.id}`);
    expect(await storedPrices(list.id)).toEqual([{ productId, priceCents: 590 }]);
  });

  it('changes the price when the product is set again', async () => {
    const list = await createList('Set Again By Form');
    await app.form(`/price-lists/${list.id}/prices`, { productId: String(productId), price: '5.90' });
    await app.form(`/price-lists/${list.id}/prices`, { productId: String(productId), price: '6.4' });
    expect(await storedPrices(list.id)).toEqual([{ productId, priceCents: 640 }]);
  });

  it.each([
    ['text', 'abc', 'Price must be an amount such as 5.90'],
    ['three decimals', '5.901', 'Price must be an amount such as 5.90'],
    ['empty', '', 'Price must be an amount such as 5.90'],
    ['above the limit', '100000.01', 'Price must be at most 100000.00'],
  ])('refuses a price that is %s, and changes nothing', async (_label, price, message) => {
    const list = await createList(`Refused ${price}`);
    const response = await app.form(`/price-lists/${list.id}/prices`, { productId: String(productId), price });
    expect(response.status).toBe(400);
    expect(response.text).toContain(message);
    expect(await storedPrices(list.id)).toEqual([]);
  });

  it('refuses a product id that is not a whole number, and changes nothing', async () => {
    const list = await createList('Bad Product');
    const response = await app.form(`/price-lists/${list.id}/prices`, { productId: 'abc', price: '5.90' });
    expect(response.status).toBe(400);
    expect(response.text).toContain('Product must be a whole number');
    expect(await storedPrices(list.id)).toEqual([]);
  });

  it('answers 404 for an unknown product, and changes nothing', async () => {
    const list = await createList('Unknown Product');
    const response = await app.form(`/price-lists/${list.id}/prices`, { productId: '999999', price: '5.90' });
    expect(response.status).toBe(404);
    expect(await storedPrices(list.id)).toEqual([]);
  });

  it('answers 404 for an unknown list', async () => {
    const response = await app.form('/price-lists/999999/prices', { productId: String(productId), price: '5.90' });
    expect(response.status).toBe(404);
  });

  it('shows a select of every product and a money input on the detail page', async () => {
    const list = await createList('Form Fields');
    const response = await app.get(`/price-lists/${list.id}`);
    expect(response.text).toContain(`<form method="post" action="/price-lists/${list.id}/prices">`);
    expect(response.text).toContain('<select name="productId">');
    expect(response.text).toContain(`<option value="${productId}">`);
    expect(response.text).toContain('<input name="price" required inputmode="decimal" placeholder="5.90"');
  });
});

describe('price list detail page', () => {
  it('shows the normal price and the list price in money, and a dash for a product not on the list', async () => {
    const list = await createList('Detail Prices');
    await app.post(`/api/price-lists/${list.id}/prices`, { productId, priceCents: 590 });
    const response = await app.get(`/price-lists/${list.id}`);
    expect(response.status).toBe(200);
    expect(response.type).toContain('text/html');
    expect(response.text).toContain('<table>');
    expect(response.text).toContain('<td class="number">12.50</td>');
    expect(response.text).toContain('<td class="number">5.90</td>');
    expect(response.text).toContain('<td class="number">-</td>');
  });

  it('lists every product, not only those with a list price', async () => {
    const list = await createList('Every Product');
    const response = await app.get(`/price-lists/${list.id}`);
    expect(response.text).toContain('PAGE-1');
    expect(response.text).toContain('PAGE-2');
  });

  it('escapes the name of the list', async () => {
    const list = await createList('<i>Lean</i> list');
    const response = await app.get(`/price-lists/${list.id}`);
    expect(response.text).toContain('&lt;i&gt;Lean&lt;/i&gt; list');
    expect(response.text).not.toContain('<i>Lean</i> list');
  });

  it.each(['999999', 'abc', '0'])('answers 404, not 500, for the list id %s', async (id) => {
    const response = await app.get(`/price-lists/${id}`);
    expect(response.status).toBe(404);
    expect(response.text).toContain('Not found');
  });
});
