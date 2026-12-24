import { spawn } from 'node:child_process';
import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import { createInterface } from 'node:readline';
import { fileURLToPath } from 'node:url';

const SERVER = fileURLToPath(new URL('../../invoice-service/server.py', import.meta.url));

export interface Running {
  url: string;
  stop(): Promise<void>;
}

/** The real invoice service on a free port. */
export async function startInvoiceService(): Promise<Running> {
  const child = spawn('python3', ['-B', SERVER], {
    env: { ...process.env, INVOICE_PORT: '0' },
    stdio: ['ignore', 'pipe', 'inherit'],
  });
  const url = await new Promise<string>((resolve, reject) => {
    child.once('error', reject);
    child.once('exit', (code) => reject(new Error(`The invoice service stopped with code ${code}`)));
    createInterface(child.stdout).once('line', (line) => resolve(line.slice(line.indexOf('http://'))));
  });
  return {
    url,
    async stop() {
      const closed = new Promise((done) => child.once('close', done));
      child.kill();
      await closed;
    },
  };
}

/** A stand-in that gives the same answer to every request. */
export async function startFixedService(status: number, body: string): Promise<Running> {
  const server = createServer((request, response) => {
    request.resume();
    response.writeHead(status).end(body);
  });
  await new Promise<void>((done) => server.listen(0, '127.0.0.1', done));
  return {
    url: `http://127.0.0.1:${(server.address() as AddressInfo).port}`,
    async stop() {
      server.closeAllConnections();
      await new Promise((done) => server.close(done));
    },
  };
}
