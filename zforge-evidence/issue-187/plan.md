# Plan: Show the weight in kilograms (issue-187, #187)

Tier: medium. Spec: `zforge-evidence/issue-187/spec.md`.

A display-only change: one pure formatter and one table column. No API, database, migration or product form change.

Commands (the only ones used):
- Tests: `bash scripts/test.sh` (type check, vitest, then the invoice-service tests). The database variables `ZFORGE_DB_HOST`, `ZFORGE_DB_PORT` and `ZFORGE_DB_URL` are already set; do not start services or hard-code values.
- Build: `npm run build`.
- Only if dependencies are missing: `bash scripts/install.sh`.

## Task 1: the `formatWeight` formatter

Files: `test/text.test.ts`, `src/shared/text.ts`.

1. Write the failing test. In `test/text.test.ts` add `formatWeight` to the import:

   ```ts
   import { formatCents, formatListPrice, formatWeight, parseHundredths, shortCode } from '../src/shared/text.js';
   ```

   and add inside `describe('text helpers', ...)`:

   ```ts
   it('writes a weight below 1000 g in grams', () => {
     expect([0, 900, 999].map(formatWeight)).toEqual(['0 g', '900 g', '999 g']);
   });

   it('writes a weight of 1000 g and more in kilograms with one decimal, rounded half up', () => {
     expect([1000, 1150, 1200, 1249, 1250, 1950, 10_000_000].map(formatWeight)).toEqual([
       '1.0 kg',
       '1.2 kg',
       '1.2 kg',
       '1.2 kg',
       '1.3 kg',
       '2.0 kg',
       '10000.0 kg',
     ]);
   });
   ```

2. Run `bash scripts/test.sh`. Expected: fails, because `src/shared/text.ts` has no export `formatWeight` (the type check stops first).
3. Implement. In `src/shared/text.ts`, after `formatListPrice`, add:

   ```ts
   /** A weight for a list: from 1000 g in kilograms with one decimal, rounded half up (1250 as "1.3 kg"); below that "900 g". */
   export function formatWeight(grams: number): string {
     if (grams < 1000) return `${grams} g`;
     const tenths = Math.floor((grams + 50) / 100);
     return `${Math.floor(tenths / 10)}.${tenths % 10} kg`;
   }
   ```

4. Run `bash scripts/test.sh`. Expected: passes.
5. Commit: `feat: format a weight in grams or kilograms (#187)`

Covers criteria 1 to 4 at the formatter level.

## Task 2: the weight column on the products page

Files: `test/products-weight-display.test.ts` (new), `src/products/routes.ts`.

1. Write the failing test. Create `test/products-weight-display.test.ts`:

   ```ts
   import { afterAll, beforeAll, describe, expect, it } from 'vitest';
   import { startApp, type TestApp } from './helpers/app.js';
   import { newProduct } from './helpers/orders.js';

   let app: TestApp;
   beforeAll(async () => {
     app = await startApp();
   });
   afterAll(async () => {
     await app.stop();
   });

   /** The last number cell (the weight) of the product with this code, on the products page. */
   async function weightCell(code: string): Promise<string> {
     const page = (await app.get('/products')).text;
     const row = page.split('<tr>').find((part) => part.includes(`<td>${code}</td>`))!;
     return [...row.matchAll(/<td class="number">([^<]*)<\/td>/g)].at(-1)![1]!;
   }

   describe('weights on the products page', () => {
     it.each([
       ['W-900', 900, '900 g'],
       ['W-999', 999, '999 g'],
       ['W-1000', 1000, '1.0 kg'],
       ['W-1200', 1200, '1.2 kg'],
       ['W-1249', 1249, '1.2 kg'],
       ['W-1250', 1250, '1.3 kg'],
     ])('shows %s (%i g) as %s', async (code, weightGrams, shown) => {
       await newProduct(app, { code, weightGrams });
       expect(await weightCell(code)).toBe(shown);
     });

     it('heads the column "Weight", without a unit', async () => {
       const page = (await app.get('/products')).text;
       expect(page).toContain('<th class="number">Weight</th>');
       expect(page).not.toContain('<th class="number">Weight (g)</th>');
     });

     it('keeps grams in the API', async () => {
       await newProduct(app, { code: 'API-1200', weightGrams: 1200 });
       const listed = (await app.get('/api/products?q=API-1200')).json.products;
       expect(listed[0].weightGrams).toBe(1200);
     });

     it('keeps the product form in grams', async () => {
       expect((await app.get('/products')).text).toContain('<label>Weight (g) <input name="weightGrams"');
       const fields = { code: 'FORM-1500', name: 'Pallet', price: '1.00', taxRate: '20', stock: '1', reorderLevel: '0', weightGrams: '1500' };
       expect((await app.form('/products', fields)).status).toBe(303);
       const listed = (await app.get('/api/products?q=FORM-1500')).json.products;
       expect(listed[0].weightGrams).toBe(1500);
       expect(await weightCell('FORM-1500')).toBe('1.5 kg');
     });
   });
   ```

2. Run `bash scripts/test.sh`. Expected: fails in the new file. The six cell cases, the heading case and the form case (its `1.5 kg` assertion) fail. The API case already passes; it guards against a regression.
3. Implement in `src/products/routes.ts`:
   - Import: `import { formatCents, formatListPrice, formatWeight, parseHundredths } from '../shared/text.js';`
   - In the table head, replace `<th class="number">Weight (g)</th>` with `<th class="number">Weight</th>`.
   - In the row, replace `<td class="number">${product.weightGrams}</td>` with `<td class="number">${formatWeight(product.weightGrams)}</td>`.
   - Leave the form label `Weight (g)` and `fromForm` unchanged.
4. Run `bash scripts/test.sh`. Expected: passes.
5. Run `npm run build`. Expected: passes.
6. Commit: `feat: show heavy products in kilograms on the products page (#187)`

Covers criteria 1 to 7.

## Criteria map

| Criterion | Task |
| --- | --- |
| 1 (900 g) | 1, 2 |
| 2 (999 g, 1.0 kg) | 1, 2 |
| 3 (1.2 kg) | 1, 2 |
| 4 (half up) | 1, 2 |
| 5 (heading) | 2 |
| 6 (API in grams) | 2 |
| 7 (form in grams) | 2 |
