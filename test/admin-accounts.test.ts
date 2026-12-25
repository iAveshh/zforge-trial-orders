import type pg from 'pg';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { signIn } from '../src/accounts/service.js';
import { hashPassword } from '../src/accounts/passwords.js';
import { createAccount, createSession, findSessionAccount } from '../src/accounts/store.js';
import { startApp, type TestApp } from './helpers/app.js';
import { createTestDatabase, type TestDatabase } from './helpers/database.js';

const WRONG = 'The email or password is wrong';

/** Waits until at least `atLeast` sessions of this database are waiting on a lock. A real lock wait, not a sleep. */
async function waitForLockWait(pool: pg.Pool, atLeast: number): Promise<void> {
  const deadline = Date.now() + 10_000;
  for (;;) {
    const { rows } = await pool.query(
      `SELECT count(*)::int AS n FROM pg_stat_activity
        WHERE datname = current_database() AND wait_event_type = 'Lock'`,
    );
    if (rows[0].n >= atLeast) return;
    if (Date.now() > deadline) throw new Error('no session waited on a lock');
    await new Promise((done) => setTimeout(done, 20));
  }
}

/** Tracks whether a promise has settled, without awaiting it. */
function track<T>(promise: Promise<T>): { settled: () => boolean; promise: Promise<T> } {
  let done = false;
  const tracked = promise.finally(() => {
    done = true;
  });
  return { settled: () => done, promise: tracked };
}

describe('switched-off accounts: sign-in and sessions', () => {
  let db: TestDatabase;

  beforeEach(async () => {
    db = await createTestDatabase();
  });

  afterEach(async () => {
    vi.restoreAllMocks();
    await db.drop();
  });

  const sessions = async (id: number) =>
    (await db.pool.query('SELECT count(*)::int AS n FROM sessions WHERE account_id = $1', [id])).rows[0].n as number;

  it('refuses a switched-off account with its correct password, with the same error and log line as a wrong password', async () => {
    const logs = vi.spyOn(console, 'log').mockImplementation(() => {});
    await createAccount(db.pool, 'off@example.com', await hashPassword('secret'), 'admin', null);
    await db.pool.query('UPDATE accounts SET active = false');

    await expect(signIn(db.pool, 'off@example.com', 'secret')).rejects.toMatchObject({
      status: 401,
      code: 'wrong_credentials',
      message: WRONG,
    });
    const offLog = logs.mock.calls.at(-1);
    logs.mockClear();
    await expect(signIn(db.pool, 'off@example.com', 'nope')).rejects.toMatchObject({ code: 'wrong_credentials' });
    expect(logs.mock.calls.at(-1)).toEqual(offLog);
  });

  it('finds no session for an account that is switched off', async () => {
    const id = await createAccount(db.pool, 'off@example.com', 'hash-1', 'admin', null);
    const token = await createSession(db.pool, id);
    await db.pool.query('UPDATE accounts SET active = false WHERE id = $1', [id]);
    expect(await findSessionAccount(db.pool, token)).toBeUndefined();
  });

  it('refuses a session of an account that is switched off with 401 sign_in_required on the next request', async () => {
    const app: TestApp = await startApp({ session: false });
    try {
      const id = await createAccount(app.db.pool, 'off@example.com', 'hash-1', 'admin', null);
      const token = await createSession(app.db.pool, id);
      await app.db.pool.query('UPDATE accounts SET active = false WHERE id = $1', [id]);
      const me = await fetch(app.base + '/api/me', { headers: { cookie: `session=${token}` } });
      expect(me.status).toBe(401);
      expect((await me.json()).error.code).toBe('sign_in_required');
    } finally {
      await app.stop();
    }
  });

  it('answers the same wrong_credentials on both sign-in routes for an account that is switched off', async () => {
    const app: TestApp = await startApp({ session: false });
    try {
      await createAccount(app.db.pool, 'off@example.com', await hashPassword('secret'), 'admin', null);
      await app.db.pool.query('UPDATE accounts SET active = false');

      const apiOff = await app.post('/api/sign-in', { email: 'off@example.com', password: 'secret' });
      const apiWrong = await app.post('/api/sign-in', { email: 'off@example.com', password: 'nope' });
      expect(apiOff.status).toBe(401);
      expect(apiOff.json.error.code).toBe('wrong_credentials');
      expect(apiOff.text).toBe(apiWrong.text);

      const formOff = await app.form('/sign-in', { email: 'off@example.com', password: 'secret' });
      const formWrong = await app.form('/sign-in', { email: 'off@example.com', password: 'nope' });
      expect(formOff.status).toBe(401);
      expect(formOff.text).toContain('data-code="wrong_credentials"');
      expect(formOff.text).toBe(formWrong.text);
    } finally {
      await app.stop();
    }
  });

  it('refuses a sign-in that waits on a switch-off, and writes no session', async () => {
    const logs = vi.spyOn(console, 'log').mockImplementation(() => {});
    const id = await createAccount(db.pool, 'race@example.com', await hashPassword('secret'), 'admin', null);
    const holder = await db.pool.connect();
    try {
      await holder.query('BEGIN');
      await holder.query('UPDATE accounts SET active = false WHERE id = $1', [id]);
      const attempt = track(signIn(db.pool, 'race@example.com', 'secret'));
      await waitForLockWait(db.pool, 1);
      expect(attempt.settled()).toBe(false);
      await holder.query('COMMIT');
      await expect(attempt.promise).rejects.toMatchObject({ status: 401, code: 'wrong_credentials', message: WRONG });
      expect(logs.mock.calls.some(([line]) => line === 'wrong credentials')).toBe(true);
      expect(await sessions(id)).toBe(0);
    } finally {
      holder.release();
    }
  });

  it('refuses createSession during a switch-off, with wrong_credentials, and writes no session', async () => {
    const id = await createAccount(db.pool, 'race2@example.com', 'hash-1', 'admin', null);
    const holder = await db.pool.connect();
    try {
      await holder.query('BEGIN');
      await holder.query('UPDATE accounts SET active = false WHERE id = $1', [id]);
      const attempt = track(createSession(db.pool, id));
      await waitForLockWait(db.pool, 1);
      expect(attempt.settled()).toBe(false);
      await holder.query('COMMIT');
      await expect(attempt.promise).rejects.toMatchObject({ status: 401, code: 'wrong_credentials', message: WRONG });
      expect(await sessions(id)).toBe(0);
    } finally {
      holder.release();
    }
  });
});
