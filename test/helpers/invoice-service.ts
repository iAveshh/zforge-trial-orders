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

/** The real invoice service behind a forwarding server that also keeps the parsed body of every request. */
export async function startRecordingService(): Promise<Running & { requests: any[] }> {
  const real = await startInvoiceService();
  const requests: any[] = [];
  const server = createServer(async (request, response) => {
    const chunks: Buffer[] = [];
    for await (const chunk of request) chunks.push(chunk as Buffer);
    const body = Buffer.concat(chunks);
    // Only the posted documents are kept: a health check (a GET with no body) is forwarded and not recorded.
    if (request.method === 'POST') requests.push(JSON.parse(body.toString('utf8')));
    const upstream = await fetch(`${real.url}${request.url}`, {
      method: request.method,
      headers: { 'content-type': 'application/json' },
      // A GET has no body; fetch refuses one, even an empty one.
      body: request.method === 'GET' || request.method === 'HEAD' ? undefined : body,
    });
    response.writeHead(upstream.status, {
      'content-type': upstream.headers.get('content-type') ?? 'application/json',
    });
    response.end(Buffer.from(await upstream.arrayBuffer()));
  });
  await new Promise<void>((done) => server.listen(0, '127.0.0.1', done));
  return {
    url: `http://127.0.0.1:${(server.address() as AddressInfo).port}`,
    requests,
    async stop() {
      server.closeAllConnections();
      await new Promise((done) => server.close(done));
      await real.stop();
    },
  };
}

/** A stand-in that takes every request and never answers, so only the caller's timeout ends the call. */
export async function startSilentService(): Promise<Running> {
  const server = createServer((request) => {
    request.resume();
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
