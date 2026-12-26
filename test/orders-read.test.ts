import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { hashPassword } from '../src/accounts/passwords.js';
import { createAccount, createSession } from '../src/accounts/store.js';
import { send, setupWorld, stopWorld, UNKNOWN_ID, type World } from './helpers/access.js';
import { adminSession } from './helpers/app.js';
import { newOrder, placedOrder, SHIPMENT } from './helpers/orders.js';

const NOT_FOUND = { error: { code: 'not_found', message: 'Order not found' } };

describe('GET /api/orders/:id', () => {
  let world: World;
  let admin: string;
  let staff: string;

  beforeAll(async () => {
    world = await setupWorld();
    admin = await adminSession(world.app);
    const { pool } = world.app.db;
    const id = await createAccount(pool, 'reader@staff.example.com', await hashPassword('staff-secret'), 'staff', null);
    staff = await createSession(pool, id);
  });

  afterAll(async () => {
    await stopWorld(world);
  });

  /** The answer for an admin and for staff, checked to be the same 200 body. */
  async function readOrder(id: number) {
    const asAdmin = await send(world.app, 'GET', `/api/orders/${id}`, admin);
    const asStaff = await send(world.app, 'GET', `/api/orders/${id}`, staff);
    expect(asAdmin.status).toBe(200);
    expect(asStaff.status).toBe(200);
    expect(asStaff.json).toEqual(asAdmin.json);
    return asAdmin.json;
  }

  it('answers a draft with its lines, and no shipment or invoice', async () => {
    const { app, product } = world;
    const order = await newOrder(app);
    const added = (await app.post(`/api/orders/${order.id}/lines`, { productId: product.id, quantity: 2 })).json;
    const read = await readOrder(order.id);
    expect(read).toEqual(added);
    expect(read.shipment).toBeNull();
    expect(read.invoiceId).toBeNull();
    expect(read.lines).toHaveLength(1);
  });

  it('answers a shipped order as the ship call did, then with the id of its invoice', async () => {
    const { app, product } = world;
    const placed = await placedOrder(app, product.id);
    const shipped = await app.post(`/api/orders/${placed.id}/ship`, SHIPMENT);
    expect(shipped.status).toBe(200);
    expect(await readOrder(placed.id)).toEqual(shipped.json);

    const invoice = (await app.post(`/api/orders/${placed.id}/invoice`)).json;
    const read = await readOrder(placed.id);
    expect(read.invoiceId).toBe(invoice.id);
    expect(read.invoiceNumber).toBe(invoice.number);
  });

  it('answers an unknown id 404 not_found', async () => {
    for (const token of [admin, staff]) {
      const answer = await send(world.app, 'GET', `/api/orders/${UNKNOWN_ID}`, token);
      expect(answer.status).toBe(404);
      expect(answer.json).toEqual(NOT_FOUND);
    }
  });

  it('answers a customer its own order, and another customer’s order as an unknown one', async () => {
    const { app, a, b } = world;
    const own = await send(app, 'GET', `/api/orders/${a.shipped}`, a.token);
    expect(own.status).toBe(200);
    expect(own.json).toEqual(await readOrder(a.shipped));

    const foreign = await send(app, 'GET', `/api/orders/${b.shipped}`, a.token);
    const unknown = await send(app, 'GET', `/api/orders/${UNKNOWN_ID}`, a.token);
    expect(foreign.status).toBe(404);
    expect(foreign.json).toEqual(NOT_FOUND);
    expect(unknown.status).toBe(404);
    expect(foreign.text).toBe(unknown.text);
  });

  it('answers 401 sign_in_required without a session', async () => {
    const answer = await send(world.app, 'GET', `/api/orders/${world.a.shipped}`);
    expect(answer.status).toBe(401);
    expect(answer.json.error.code).toBe('sign_in_required');
  });
});
