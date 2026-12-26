import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { hashPassword } from '../src/accounts/passwords.js';
import { createAccount, createSession } from '../src/accounts/store.js';
import { send, setupWorld, stopWorld, type World } from './helpers/access.js';
import { adminSession } from './helpers/app.js';

describe('the download button on the orders page (issue-139)', () => {
  let world: World;
  let tokens: [string, string][];

  beforeAll(async () => {
    world = await setupWorld();
    const { pool } = world.app.db;
    const staff = await createAccount(pool, 'download-staff@example.com', await hashPassword('staff-secret'), 'staff', null);
    tokens = [
      ['admin', await adminSession(world.app)],
      ['staff', await createSession(pool, staff)],
      ['customer', world.a.token],
    ];
  });

  afterAll(async () => {
    await stopWorld(world);
  });

  it('shows one Download CSV link with the button class to every role (criterion 1)', async () => {
    for (const [role, token] of tokens) {
      const answer = await send(world.app, 'GET', '/orders', token);
      expect(answer.status, role).toBe(200);
      expect(answer.text.match(/href="\/api\/orders\.csv"/g), role).toHaveLength(1);
      expect(answer.text, role).toContain('<a class="button" href="/api/orders.csv">Download CSV</a>');
    }
  });

  it('gives that class a border, padding and a background (criterion 2)', async () => {
    for (const [role, token] of tokens) {
      const { text } = await send(world.app, 'GET', '/orders', token);
      const style = /<style>([\s\S]*?)<\/style>/.exec(text)?.[1] ?? '';
      const rule = /a\.button\s*\{([^}]*)\}/.exec(style)?.[1] ?? '';
      expect(rule, role).toMatch(/\bborder:/);
      expect(rule, role).toMatch(/\bpadding:/);
      expect(rule, role).toMatch(/\bbackground:/);
    }
  });
});
