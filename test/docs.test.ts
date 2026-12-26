import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const README = readFileSync(new URL('../README.md', import.meta.url), 'utf8');
const API = readFileSync(new URL('../docs/api.md', import.meta.url), 'utf8');

describe('documentation of the customer import', () => {
  it('says how to run it', () => {
    expect(README).toContain('node scripts/import-customers.mjs');
  });
});

describe('documentation of the shipping', () => {
  it('states the free shipping rule of 100.00 net in the README, and no longer the flat 7.50', () => {
    expect(README).toContain('100.00');
    expect(README).not.toContain('Shipping is 7.50 for each order');
  });

  it('shows the camelCase shippingCents of an invoice in the API document, consistent with its totals', () => {
    // The example invoice has goods of 25.00 net (2 at 12.50), so 7.50 shipping: 32.50 net.
    expect(API).toContain('"shippingCents": 750');
    expect(API).toContain('"netCents": 3250');
    expect(API).not.toContain('shipping_cents');
  });
});

describe('documentation of payments over several invoices', () => {
  it('describes the route, its error codes and the lines of a failed payment', () => {
    expect(API).toContain('POST /api/payments');
    expect(API).toContain('`too_much`');
    expect(API).toContain('`mixed_customers`');
    expect(README).not.toContain('One payment pays one whole invoice');
    expect(README).toContain('one line for each invoice with a share');
  });
});

describe('documentation of reading one order', () => {
  const call = '`GET /api/orders/:id`';
  const lineStarting = (start: string) => API.split('\n').find((line) => line.startsWith(start)) ?? '';

  it('describes the call, allows it to a customer and names it in the error rows', () => {
    expect(lineStarting(`| ${call} |`)).not.toBe('');
    expect(lineStarting('Access rule.')).toContain(call);
    expect(lineStarting('| `not_found` |')).toContain(call);
    expect(lineStarting('| `internal_error` |')).toContain(call);
  });
});

describe('documentation of removing a line', () => {
  const call = '`POST /api/orders/:id/remove-line`';
  const lineStarting = (start: string) => API.split('\n').find((line) => line.startsWith(start)) ?? '';

  it('describes the call and names it in its error rows', () => {
    expect(lineStarting(`| ${call} |`)).toContain('"lineId": 3');
    for (const code of ['invalid_input', 'too_large', 'foreign_origin', 'not_found', 'not_draft', 'internal_error']) {
      expect(lineStarting(`| \`${code}\` |`), code).toContain(call);
    }
    expect(lineStarting('| `not_found` |')).toContain(`${call} (order or line)`);
  });
});

describe('documentation of the barcodes', () => {
  it('describes the field, the scan route and the new error code', () => {
    expect(API).toContain('"barcode": "4006381333931"');
    expect(API).toContain('`POST /api/products/scan`');
    expect(API).toContain('`barcode_taken`');
  });
});

describe('documentation of the unusually large orders', () => {
  it('states the rule of the warning in the README', () => {
    expect(README).toContain('more than 10 times the largest quantity of one product');
  });
});

describe('documentation of changing the note of a draft', () => {
  const call = '`POST /api/orders/:id/note`';
  const lineStarting = (start: string) => API.split('\n').find((line) => line.startsWith(start)) ?? '';

  it('describes the call, names it in the error rows and says it in the README', () => {
    expect(lineStarting(`| ${call} |`)).not.toBe('');
    for (const code of ['invalid_input', 'too_large', 'foreign_origin', 'not_found', 'not_draft', 'internal_error']) {
      expect(lineStarting(`| \`${code}\` |`), code).toContain(call);
    }
    expect(README).toContain('The note of a draft can be changed');
  });
});
