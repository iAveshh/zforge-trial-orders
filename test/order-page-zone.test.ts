import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { shippingZone } from '../src/shared/shipping-zone.js';
import { send, setupWorld, stopWorld, type World } from './helpers/access.js';

/** The value under the title Zone, or null when the page has no such title. */
const zoneOf = (page: string) => page.match(/<dt>Zone<\/dt>\s*<dd>([^<]*)<\/dd>/)?.[1] ?? null;

describe('order page: the delivery zone of the customer', () => {
  let world: World;
  beforeAll(async () => {
    world = await setupWorld();
  });
  afterAll(async () => {
    await stopWorld(world);
  });

  const moveCustomer = (country: string, postcode: string) =>
    world.app.db.pool.query('UPDATE customers SET country = $2, postcode = $3 WHERE id = $1', [
      world.a.customerId,
      country,
      postcode,
    ]);

  it.each([
    ['United Kingdom', 'PM1 2AB', 'Local'],
    ['UK', 'sp2 1aa', 'Local'],
    ['United Kingdom', 'EF3 4CD', 'National'],
    ['GB', 'PMX 1AB', 'National'],
    ['Germany', '47533', 'Abroad'],
  ])('shows the zone of %s %s as %s, to staff and to the customer', async (country, postcode, zone) => {
    const { app, a } = world;
    await moveCustomer(country, postcode);
    expect(shippingZone(country, postcode)).toBe(zone);

    const staff = await app.get(`/orders/${a.placed}`);
    expect(staff.status).toBe(200);
    expect(zoneOf(staff.text)).toBe(zone);
    expect(staff.text).toMatch(/<dt>Customer<\/dt>\s*<dd>[^<]*<\/dd>\s*<dt>Zone<\/dt>/);

    const own = await send(app, 'GET', `/orders/${a.placed}`, a.token);
    expect(own.status).toBe(200);
    expect(zoneOf(own.text)).toBe(zone);
  });

  it('shows no zone on the order list, to staff or to the customer', async () => {
    const { app, a } = world;
    for (const list of [await app.get('/orders'), await send(app, 'GET', '/orders', a.token)]) {
      expect(list.status).toBe(200);
      expect(list.text).toContain(`href="/orders/${a.placed}"`);
      expect(list.text).not.toContain('Zone');
    }
  });
});
