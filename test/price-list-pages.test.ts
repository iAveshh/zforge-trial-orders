import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { startApp, type TestApp } from './helpers/app.js';

let app: TestApp;
beforeAll(async () => {
  app = await startApp();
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
