import { createServer, type AddressInfo, type Socket } from 'node:net';
import type pg from 'pg';
import { afterEach, describe, expect, it } from 'vitest';
import { startApp, type TestApp } from './helpers/app.js';
import { startFixedService, startInvoiceService, type Running } from './helpers/invoice-service.js';

const DOWN_INVOICE = { status: 'down', database: 'ok', invoiceService: 'down' };
const DOWN_DATABASE = { status: 'down', database: 'down', invoiceService: 'ok' };

const apps: TestApp[] = [];
const services: Running[] = [];
afterEach(async () => {
  for (const app of apps.splice(0)) await app.stop();
  for (const service of services.splice(0)) await service.stop();
});

async function withInvoiceService(service: Running) {
  services.push(service);
  return startApp({ invoiceServiceUrl: service.url });
}

describe('health with the database and the invoice service', () => {
  it('answers 503 when the invoice service is stopped', async () => {
    const stopped = await startInvoiceService();
    await stopped.stop();
    const app = await startApp({ invoiceServiceUrl: stopped.url });
    apps.push(app);
    const response = await app.get('/health');
    expect(response.status).toBe(503);
    expect(response.json).toEqual(DOWN_INVOICE);
  });

  it('answers 503 when the invoice service fails', async () => {
    const app = await withInvoiceService(await startFixedService(500, '{}'));
    apps.push(app);
    const response = await app.get('/health');
    expect(response.status).toBe(503);
    expect(response.json).toEqual(DOWN_INVOICE);
  });

  it('answers 503 when the invoice service gives the wrong body', async () => {
    const app = await withInvoiceService(await startFixedService(200, '{"status":"no"}'));
    apps.push(app);
    const response = await app.get('/health');
    expect(response.status).toBe(503);
    expect(response.json).toEqual(DOWN_INVOICE);
  });

  it('answers 503 within 3 seconds when the invoice service never answers', async () => {
    const sockets: Socket[] = [];
    const silent = createServer((socket) => {
      sockets.push(socket);
    });
    await new Promise<void>((done) => silent.listen(0, '127.0.0.1', done));
    const url = `http://127.0.0.1:${(silent.address() as AddressInfo).port}`;
    services.push({
      url,
      async stop() {
        for (const socket of sockets) socket.destroy();
        await new Promise((done) => silent.close(done));
      },
    });
    const app = await startApp({ invoiceServiceUrl: url });
    apps.push(app);
    const start = Date.now();
    const response = await app.get('/health');
    const elapsed = Date.now() - start;
    expect(response.status).toBe(503);
    expect(response.json).toEqual(DOWN_INVOICE);
    expect(elapsed).toBeLessThan(3000);
  });

  it('answers 503 within 3 seconds when the database query never answers', async () => {
    const invoiceUp = await startInvoiceService();
    services.push(invoiceUp);
    const hanging = { query: () => new Promise(() => {}) } as unknown as pg.Pool;
    const app = await startApp({ pool: hanging, invoiceServiceUrl: invoiceUp.url });
    apps.push(app);
    const start = Date.now();
    const response = await app.get('/health');
    const elapsed = Date.now() - start;
    expect(response.status).toBe(503);
    expect(response.json).toEqual(DOWN_DATABASE);
    expect(elapsed).toBeLessThan(3000);
  });

  it('answers 503 when the database query fails', async () => {
    const invoiceUp = await startInvoiceService();
    services.push(invoiceUp);
    const rejecting = { query: () => Promise.reject(new Error('gone')) } as unknown as pg.Pool;
    const app = await startApp({ pool: rejecting, invoiceServiceUrl: invoiceUp.url });
    apps.push(app);
    const response = await app.get('/health');
    expect(response.status).toBe(503);
    expect(response.json).toEqual(DOWN_DATABASE);
  });

  it('gives the query a 2 second timeout and waits about that long', async () => {
    const invoiceUp = await startInvoiceService();
    services.push(invoiceUp);
    const recorded: unknown[] = [];
    const recording = {
      query: (query: unknown) => {
        recorded.push(query);
        return new Promise(() => {});
      },
    } as unknown as pg.Pool;
    const app = await startApp({ pool: recording, invoiceServiceUrl: invoiceUp.url });
    apps.push(app);
    const start = Date.now();
    const response = await app.get('/health');
    const elapsed = Date.now() - start;
    expect(response.status).toBe(503);
    expect(response.json).toEqual(DOWN_DATABASE);
    expect(elapsed).toBeGreaterThanOrEqual(1900);
    expect(elapsed).toBeLessThan(3000);
    expect(recorded).toHaveLength(1);
    expect(recorded[0]).toMatchObject({ text: 'SELECT 1', query_timeout: 2000 });
  });
});
