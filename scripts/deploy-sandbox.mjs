#!/usr/bin/env node
// Sandbox deploy: build, copy into .sandbox-deploy/<env>/, start both parts on free ports with a
// temporary database, check /health, then stop both and remove the database.
// Exit 0 only if both health checks returned 200.
import { spawn, spawnSync } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { cpSync, mkdirSync, rmSync } from 'node:fs';
import { createServer } from 'node:net';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import pg from 'pg';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const env = process.env.ZFORGE_ENVIRONMENT || 'staging';
if (!/^[A-Za-z0-9._-]{1,40}$/.test(env) || env === '.' || env === '..') {
  console.error(`invalid ZFORGE_ENVIRONMENT ${JSON.stringify(env)}: expected 1-40 of A-Z a-z 0-9 . _ -`);
  process.exit(2);
}
const databaseUrl = process.env.DATABASE_URL || process.env.ZFORGE_DB_URL;
if (!databaseUrl) {
  console.error('No database address: set DATABASE_URL (or ZFORGE_DB_URL) to a Postgres server.');
  process.exit(2);
}

const children = [];
let database;
let creating;
let cleaning;

async function admin(sql) {
  const client = new pg.Client({ connectionString: databaseUrl });
  await client.connect();
  try {
    await client.query(sql);
  } finally {
    await client.end();
  }
}

function cleanUp() {
  cleaning ??= (async () => {
    for (const child of children) child.process.kill('SIGKILL');
    await Promise.all(children.map((child) => child.closed));
    if (database) {
      // A CREATE that is still running is waited for, so that the DROP comes after it.
      await creating.catch(() => {});
      await admin(`DROP DATABASE IF EXISTS ${database} WITH (FORCE)`);
    }
  })();
  return cleaning;
}
for (const signal of ['SIGINT', 'SIGTERM', 'SIGHUP']) {
  process.on(signal, () => void cleanUp().finally(() => process.exit(130)));
}

function freePort() {
  return new Promise((res, rej) => {
    const server = createServer();
    server.once('error', rej);
    server.listen(0, '127.0.0.1', () => {
      const { port } = server.address();
      server.close(() => res(port));
    });
  });
}

function start(command, args, cwd, extra) {
  // Nothing is started once the cleaning up has begun: it would not be stopped.
  if (cleaning) throw new Error('stopped');
  const child = spawn(command, args, { cwd, env: { ...process.env, ...extra }, stdio: ['ignore', 'ignore', 'inherit'] });
  const entry = { process: child, ended: false, closed: new Promise((res) => child.once('close', res)) };
  child.once('exit', () => (entry.ended = true));
  child.once('error', (error) => {
    console.error(`${command} did not start: ${error.message}`);
    entry.ended = true;
  });
  children.push(entry);
  return entry;
}

async function healthy(port, child) {
  const deadline = Date.now() + 20_000;
  let last = 'no response';
  while (Date.now() < deadline && !child.ended) {
    try {
      const response = await fetch(`http://127.0.0.1:${port}/health`, { signal: AbortSignal.timeout(1000) });
      if (response.status === 200) return;
      last = `status ${response.status}`;
    } catch (error) {
      last = error instanceof Error ? error.message : String(error);
    }
    await new Promise((res) => setTimeout(res, 200));
  }
  throw new Error(`health check failed on port ${port}: ${child.ended ? 'process exited early' : last}`);
}

// The build does not remove files whose source is gone.
rmSync(join(root, 'dist'), { recursive: true, force: true });

// One command string, so that npm is also found on Windows.
const build = spawnSync('npm run build', { cwd: root, stdio: 'inherit', shell: true });
if (build.status !== 0) {
  console.error('build failed');
  process.exit(1);
}

const target = join(root, '.sandbox-deploy', env);
rmSync(target, { recursive: true, force: true });
mkdirSync(target, { recursive: true });
for (const name of ['dist', 'db', 'invoice-service', 'package.json']) {
  cpSync(join(root, name), join(target, name), { recursive: true });
}

try {
  database = `order_desk_deploy_${randomBytes(6).toString('hex')}`;
  creating = admin(`CREATE DATABASE ${database}`);
  await creating;
  const url = new URL(databaseUrl);
  url.pathname = `/${database}`;

  const port = await freePort();
  const invoicePort = await freePort();
  const service = start('python3', ['-B', 'invoice-service/server.py'], target, { INVOICE_PORT: String(invoicePort) });
  await healthy(invoicePort, service);
  const app = start(process.execPath, ['dist/server.js'], target, {
    PORT: String(port),
    HOST: '127.0.0.1',
    INVOICE_PORT: String(invoicePort),
    DATABASE_URL: url.href,
  });
  await healthy(port, app);
  console.log(`deployed ${env} on port ${port}`);
} catch (error) {
  console.error(`${env}: ${error.message}`);
  process.exitCode = 1;
} finally {
  await cleanUp();
}
