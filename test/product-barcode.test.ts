import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { startApp, type TestApp } from './helpers/app.js';
import { WIDGET } from './helpers/fixtures.js';

let app: TestApp;
beforeAll(async () => {
  app = await startApp();
});
afterAll(async () => {
  await app.stop();
});

const add = (code: string, extra: Record<string, unknown> = {}) => app.post('/api/products', { ...WIDGET, code, ...extra });
const listed = async () => (await app.get('/api/products')).json.products as { code: string; barcode: string | null }[];

describe('adding a product with a barcode', () => {
  it('answers and lists the barcode, trimmed, with its leading zeros', async () => {
    const created = await add('BC-1', { barcode: ' 0012345678905 ' });
    expect(created.status).toBe(201);
    expect(created.json.barcode).toBe('0012345678905');
    expect(await listed()).toContainEqual(created.json);
  });

  it('adds several products with no, a null or a blank barcode', async () => {
    for (const [code, extra] of [
      ['NO-1', {}],
      ['NO-2', {}],
      ['NO-3', { barcode: null }],
      ['NO-4', { barcode: '' }],
      ['NO-5', { barcode: '   ' }],
    ] as const) {
      const created = await add(code, extra);
      expect(created.status, code).toBe(201);
      expect(created.json.barcode, code).toBeNull();
    }
  });

  it.each(['4006381333932', '400638133393', '40063813339310', '400638133393a', 4006381333931])(
    'refuses the barcode %j and adds nothing',
    async (barcode) => {
      const before = (await listed()).length;
      const response = await add('BAD-1', { barcode });
      expect(response.status).toBe(400);
      expect(response.json.error.code).toBe('invalid_input');
      expect(await listed()).toHaveLength(before);
    },
  );

  it('refuses a barcode that is taken and adds nothing', async () => {
    expect((await add('TK-1', { barcode: '5901234123457' })).status).toBe(201);
    const before = (await listed()).length;
    const response = await add('TK-2', { barcode: '5901234123457' });
    expect(response.status).toBe(409);
    expect(response.json.error.code).toBe('barcode_taken');
    expect(await listed()).toHaveLength(before);
  });

  it('still answers code_taken for a taken code, also when the barcode is taken too', async () => {
    expect((await add('CT-1', { barcode: '9780306406157' })).status).toBe(201);
    for (const barcode of ['9780306406157', '0000000000000']) {
      const response = await add('CT-1', { barcode });
      expect(response.status).toBe(409);
      expect(response.json.error.code).toBe('code_taken');
    }
  });

  it('lets only one of several requests at once have a barcode', async () => {
    const answers = await Promise.all([1, 2, 3, 4, 5].map((n) => add(`RACE-${n}`, { barcode: '4006381333931' })));
    expect(answers.map((answer) => answer.status).sort()).toEqual([201, 409, 409, 409, 409]);
    for (const answer of answers.filter((a) => a.status === 409)) expect(answer.json.error.code).toBe('barcode_taken');
    expect((await listed()).filter((product) => product.code.startsWith('RACE-'))).toHaveLength(1);
  });
});
