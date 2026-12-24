import type { Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { createApp, type AppOptions } from '../../src/app.js';
import { createTestDatabase, type TestDatabase } from './database.js';

export interface TestApp {
  db: TestDatabase;
  base: string;
  get(path: string): Promise<{ status: number; type: string; text: string; json: any }>;
  post(path: string, body?: unknown): Promise<{ status: number; type: string; text: string; json: any }>;
  form(
    path: string,
    fields?: Record<string, string>,
    headers?: Record<string, string>,
  ): Promise<{ status: number; location: string; text: string }>;
  stop(): Promise<void>;
}

async function read(response: Response) {
  const type = response.headers.get('content-type') ?? '';
  const text = await response.text();
  return { status: response.status, type, text, json: type.includes('json') ? JSON.parse(text) : undefined };
}

/** The application on a free port, with a database of its own. */
export async function startApp(options: Partial<AppOptions> = {}): Promise<TestApp> {
  const db = await createTestDatabase();
  const server: Server = createApp({ pool: db.pool, ...options });
  await new Promise<void>((done) => server.listen(0, '127.0.0.1', done));
  const base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  return {
    db,
    base,
    get: async (path) => read(await fetch(base + path)),
    post: async (path, body) =>
      read(
        await fetch(base + path, {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: typeof body === 'string' ? body : JSON.stringify(body ?? {}),
        }),
      ),
    async form(path, fields = {}, headers = {}) {
      const response = await fetch(base + path, {
        method: 'POST',
        headers: { origin: base, ...headers },
        body: new URLSearchParams(fields),
        redirect: 'manual',
      });
      return {
        status: response.status,
        location: response.headers.get('location') ?? '',
        text: await response.text(),
      };
    },
    async stop() {
      server.closeAllConnections();
      await new Promise((done) => server.close(done));
      await db.drop();
    },
  };
}
