import { spawn, spawnSync, type ChildProcess } from 'node:child_process';
import { cpSync, mkdtempSync, rmSync, symlinkSync } from 'node:fs';
import { connect, createServer, type AddressInfo, type Socket } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createInterface } from 'node:readline';
import { fileURLToPath } from 'node:url';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createEmptyDatabase, type TestDatabase } from './helpers/database.js';

const root = fileURLToPath(new URL('..', import.meta.url));

let build: string;
let db: TestDatabase;
let server: ChildProcess | undefined;
let socket: Socket | undefined;
beforeAll(async () => {
  // A build of its own, so that the test does not depend on dist/ being there or current.
  build = mkdtempSync(join(tmpdir(), 'order-desk-'));
  const tsc = join(root, 'node_modules/typescript/bin/tsc');
  const result = spawnSync(process.execPath, [tsc, '-p', 'tsconfig.build.json', '--outDir', join(build, 'dist')], {
    cwd: root,
    encoding: 'utf8',
  });
  expect(result.status, result.stdout).toBe(0);
  for (const name of ['db', 'package.json']) cpSync(join(root, name), join(build, name), { recursive: true });
  symlinkSync(join(root, 'node_modules'), join(build, 'node_modules'), 'junction');
  db = await createEmptyDatabase();
});
afterAll(async () => {
  socket?.destroy();
  server?.kill('SIGKILL');
  await db?.drop();
  rmSync(build, { recursive: true, force: true });
});

async function freePort(): Promise<number> {
  const probe = createServer();
  await new Promise<void>((done) => probe.listen(0, '127.0.0.1', done));
  const { port } = probe.address() as AddressInfo;
  await new Promise((done) => probe.close(done));
  return port;
}

// Windows cannot send a process a signal that it can handle.
describe.skipIf(process.platform === 'win32')('shutdown', () => {
  it.each([
    ['headers', 'GET /health HTTP/1.1\r\nHost: localhost\r\n'],
    ['body', 'POST /api/customers HTTP/1.1\r\nHost: localhost\r\nContent-Length: 100\r\n\r\n{'],
  ])('ends about 5 seconds after SIGTERM with half-sent %s', async (_part, half) => {
    const port = await freePort();
    const invoicePort = await freePort();
    const child = spawn(process.execPath, ['dist/server.js'], {
      cwd: build,
      env: { ...process.env, DATABASE_URL: db.url, PORT: String(port), HOST: '127.0.0.1', INVOICE_PORT: String(invoicePort) },
      stdio: ['ignore', 'pipe', 'ignore'],
    });
    server = child;
    const exited = new Promise<number | null>((done) => child.once('exit', done));
    await new Promise((done, fail) => {
      child.once('exit', (code) => fail(new Error(`The server stopped with code ${code}`)));
      createInterface(child.stdout!).once('line', done);
    });

    socket = connect(port, '127.0.0.1');
    socket.on('error', () => {});
    await new Promise<void>((done) => socket!.write(half, () => done()));
    // A whole request on a second connection, so that the server has read the first.
    const health = await fetch(`http://127.0.0.1:${port}/health`);
    expect(health.status).toBe(503);
    expect(await health.json()).toEqual({ status: 'down', database: 'ok', invoiceService: 'down' });

    const start = Date.now();
    child.kill('SIGTERM');
    expect(await exited).toBe(0);
    expect(Date.now() - start).toBeGreaterThan(4000);
    expect(Date.now() - start).toBeLessThan(10_000);
  });
});
