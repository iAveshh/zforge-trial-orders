import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { startApp, type TestApp } from './helpers/app.js';
import { CUSTOMER } from './helpers/fixtures.js';

let app: TestApp;
beforeAll(async () => {
  app = await startApp();
});
afterAll(() => app.stop());

let added = 0;
async function addCustomers(count: number): Promise<void> {
  for (let i = 0; i < count; i++) {
    added++;
    const email = `count-${added}@example.com`;
    const response = await app.post('/api/customers', { ...CUSTOMER, name: `Count ${added}`, email });
    expect(response.status).toBe(201);
  }
}

/** The text of the count paragraph directly above the customers table, on the page sorted by name and by city. */
async function shown(): Promise<(string | undefined)[]> {
  const texts = [];
  for (const path of ['/customers', '/customers?sort=city']) {
    const page = await app.get(path);
    expect(page.status).toBe(200);
    const match = /<p class="count">([^<]*)<\/p>\s*<div class="table">\s*<table>\s*<thead>\s*<tr>\s*<th>Name<\/th>/.exec(page.text);
    texts.push(match?.[1]);
  }
  return texts;
}

const both = (text: string) => [text, text];

describe('customer count on the customers page', () => {
  // One test, because the steps depend on their order: the list only grows.
  it('says 0 customers, 1 customer, then the plural (AC1 to AC4)', async () => {
    expect(await shown()).toEqual(both('0 customers'));
    await addCustomers(1);
    expect(await shown()).toEqual(both('1 customer'));
    await addCustomers(1);
    expect(await shown()).toEqual(both('2 customers'));
    await addCustomers(10);
    expect(await shown()).toEqual(both('12 customers'));
    expect((await app.get('/customers')).text.split('class="count"')).toHaveLength(2);
  });

  // A regression guard: it passes before the change and must still pass after it.
  it('leaves the overview and the API unchanged (AC5)', async () => {
    const api = await app.get('/api/customers');
    expect(Object.keys(api.json)).toEqual(['customers']);
    const overview = (await app.get('/')).text;
    expect(overview).toMatch(new RegExp(`<dt><a href="/customers">Customers</a></dt>\\s*<dd>${api.json.customers.length}</dd>`));
    expect(overview).not.toContain('class="count"');
  });
});
