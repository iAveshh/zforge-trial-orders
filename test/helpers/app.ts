import type { Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import pino from 'pino';
import { createApp, type AppOptions } from '../../src/app.js';
import { hashPassword } from '../../src/accounts/passwords.js';
import { createAccount, createSession, type Role } from '../../src/accounts/store.js';
import { createTestDatabase, type TestDatabase } from './database.js';

export interface StartOptions extends Partial<AppOptions> {
  /** false: no account and no session are made, and no cookie is sent. Default: a signed-in session. */
  session?: boolean;
}

export interface Answer {
  status: number;
  type: string;
  text: string;
  json: any;
  /** The location header, or '' when there is none. A redirect is not followed. */
  location: string;
}

export interface TestApp {
  db: TestDatabase;
  base: string;
  /** The token of the session the helper signed in (admin, or staff in the staff run); undefined with session: false. */
  session: string | undefined;
  get(path: string): Promise<Answer>;
  post(path: string, body?: unknown): Promise<Answer>;
  form(path: string, fields?: Record<string, string>, headers?: Record<string, string>): Promise<Answer>;
  stop(): Promise<void>;
}

/**
 * The role the helper signs in. Only the test-only value `staff` changes it; any other value means admin.
 * Nothing under src/ reads this value.
 */
export function testRole(): Role {
  return process.env.ZFORGE_TEST_ROLE === 'staff' ? 'staff' : 'admin';
}

/** Hashing is slow on purpose, so each test file does it once for the account of the helper. */
let helperHash: Promise<string> | undefined;

let adminAccounts = 0;

/**
 * A session of an admin account of its own, whatever the run's role is. Staff may not cancel a placed order, so the
 * tests that cancel one use this session.
 */
export async function adminSession(app: TestApp): Promise<string> {
  adminAccounts += 1;
  const hash = await (helperHash ??= hashPassword('helper-secret'));
  const id = await createAccount(app.db.pool, `admin-${adminAccounts}@helper.example.com`, hash, 'admin', null);
  return createSession(app.db.pool, id);
}

async function read(response: Response): Promise<Answer> {
  const type = response.headers.get('content-type') ?? '';
  const text = await response.text();
  return {
    status: response.status,
    type,
    text,
    json: type.includes('json') ? JSON.parse(text) : undefined,
    location: response.headers.get('location') ?? '',
  };
}

/** The request log of the helper's apps: silent, so test output stays readable. A test may pass its own logger. */
const silent = pino({ level: 'silent' });

/** The application on a free port, with a database of its own. */
export async function startApp(options: StartOptions = {}): Promise<TestApp> {
  const { session: withSession = true, pool: ownPool, ...rest } = options;
  const db = await createTestDatabase();
  let session: string | undefined;
  if (withSession) {
    const role = testRole();
    const id = await createAccount(db.pool, `${role}@helper.example.com`, await (helperHash ??= hashPassword('helper-secret')), role, null);
    session = await createSession(db.pool, id);
  }
  // The rows the helper creates are in db.pool; a test's own pool (health checks) is passed to the app only.
  const server: Server = createApp({ logger: silent, ...rest, pool: ownPool ?? db.pool });
  await new Promise<void>((done) => server.listen(0, '127.0.0.1', done));
  const base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  const cookie: Record<string, string> = session === undefined ? {} : { cookie: `session=${session}` };
  return {
    db,
    base,
    session,
    get: async (path) => read(await fetch(base + path, { headers: cookie, redirect: 'manual' })),
    post: async (path, body) =>
      read(
        await fetch(base + path, {
          method: 'POST',
          headers: { 'content-type': 'application/json', ...cookie },
          body: typeof body === 'string' ? body : JSON.stringify(body ?? {}),
          redirect: 'manual',
        }),
      ),
    async form(path, fields = {}, headers = {}) {
      const response = await fetch(base + path, {
        method: 'POST',
        headers: { origin: base, ...cookie, ...headers },
        body: new URLSearchParams(fields),
        redirect: 'manual',
      });
      return read(response);
    },
    async stop() {
      server.closeAllConnections();
      await new Promise((done) => server.close(done));
      await db.drop();
    },
  };
}
