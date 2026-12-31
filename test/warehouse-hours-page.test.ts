import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { startApp, type TestApp } from './helpers/app.js';

let app: TestApp;

beforeAll(async () => {
  app = await startApp();
});
afterAll(() => app.stop());

async function addWarehouse(change: Record<string, unknown>): Promise<number> {
  const response = await app.post('/api/warehouses', {
    name: `Depot ${Math.random().toString(36).slice(2)}`,
    city: 'Town',
    ...change,
  });
  expect(response.status).toBe(201);
  return response.json.id;
}

/** The hours line sits between the piece count and the table. */
function expectHoursLine(page: string, line: string): void {
  const at = page.indexOf(line);
  expect(at).toBeGreaterThan(-1);
  expect(at).toBeGreaterThan(page.indexOf('<p class="count">'));
  expect(at).toBeLessThan(page.indexOf('<div class="table">'));
}

describe('the warehouse page shows the opening hours', () => {
  it('shows the hours under the piece count, before the table', async () => {
    const id = await addWarehouse({ hours: 'Mon-Fri 7:00-16:00' });
    const page = (await app.get(`/warehouses/${id}`)).text;
    expectHoursLine(page, 'Opening hours: Mon-Fri 7:00-16:00');
  });

  it('shows "not given" when the warehouse has no hours', async () => {
    const id = await addWarehouse({});
    const page = (await app.get(`/warehouses/${id}`)).text;
    expectHoursLine(page, 'Opening hours: not given');
  });

  it('shows the hours with markup escaped, not as markup', async () => {
    const id = await addWarehouse({ hours: '<b>Open</b>' });
    const page = (await app.get(`/warehouses/${id}`)).text;
    expect(page).toContain('Opening hours: &lt;b&gt;Open&lt;/b&gt;');
    expect(page).not.toContain('<b>Open</b>');
  });
});
