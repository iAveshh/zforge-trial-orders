# Plan: round prices for display (issue-160)

Spec: `zforge-evidence/issue-160/spec.md`. Tier: medium. No migration, no API change, no new dependency.

Two tasks. Each leaves the tree green. Commands: `bash scripts/test.sh` (type check, vitest, invoice service tests) and `npm run build`.

## Task 1: display function for a list price

Files: `src/shared/text.ts`, `test/text.test.ts`. Covers the rounding rule of criteria 1 and 2.

1. Write the failing test. In `test/text.test.ts`, change the import to

   ```ts
   import { formatCents, formatListPrice, parseHundredths, shortCode } from '../src/shared/text.js';
   ```

   and add inside `describe('text helpers', ...)`, after the test `writes cents as an amount`:

   ```ts
   it('writes a list price of 100.00 and more in whole units, rounded half up', () => {
     expect([10000, 10049, 10050, 123449, 123450].map(formatListPrice)).toEqual(['100', '100', '101', '1234', '1235']);
   });

   it('keeps the cents of a list price below 100.00', () => {
     expect([0, 29, 9950, 9999].map(formatListPrice)).toEqual(['0.00', '0.29', '99.50', '99.99']);
   });
   ```

2. Run `bash scripts/test.sh`. Expected: fails at the type check, because `../src/shared/text.js` has no export `formatListPrice`.
3. Implement. In `src/shared/text.ts`, directly after `formatCents` (which stays unchanged):

   ```ts
   /** A price for a list: from 100.00 in whole units, rounded half up (123450 as "1235"); below that as formatCents. */
   export function formatListPrice(cents: number): string {
     return cents >= 10000 ? String(Math.floor((cents + 50) / 100)) : formatCents(cents);
   }
   ```

4. Run `bash scripts/test.sh`. Expected: passes. Run `npm run build`. Expected: passes.
5. Commit: `Add a display function that rounds list prices from 100.00 (#160)`

## Task 2: use it in the Price column of the products page

Files: `src/products/routes.ts`, new `test/products-price-display.test.ts`. Covers criteria 1, 2, 3 and 4.

1. Write the test file `test/products-price-display.test.ts`:

   ```ts
   import { afterAll, beforeAll, describe, expect, it } from 'vitest';
   import { startApp, type TestApp } from './helpers/app.js';
   import { startInvoiceService, type Running } from './helpers/invoice-service.js';
   import { newProduct, placedOrder } from './helpers/orders.js';

   let service: Running;
   let app: TestApp;
   beforeAll(async () => {
     service = await startInvoiceService();
     app = await startApp({ invoiceServiceUrl: service.url });
   });
   afterAll(async () => {
     await app.stop();
     await service.stop();
   });

   /** The Price and Tax cells of the product with this code, on the products page at this path. */
   async function cells(code: string, path = '/products'): Promise<string[]> {
     const page = (await app.get(path)).text;
     const row = page.split('<tr>').find((part) => part.includes(`<td>${code}</td>`))!;
     return [...row.matchAll(/<td class="number">([^<]*)<\/td>/g)].slice(0, 2).map((match) => match[1]!);
   }

   describe('prices on the products page', () => {
     it.each([
       ['R-123450', 123450, '1235'],
       ['R-123449', 123449, '1234'],
       ['R-10000', 10000, '100'],
       ['R-9999', 9999, '99.99'],
       ['R-29', 29, '0.29'],
     ])('shows %s (%i cents) as %s', async (code, priceCents, shown) => {
       await newProduct(app, { code, priceCents, taxRate: 2000 });
       expect(await cells(code)).toEqual([shown, '20.00%']);
     });

     it('rounds in the search results too', async () => {
       await newProduct(app, { code: 'FIND-1', priceCents: 123450 });
       expect((await cells('FIND-1', '/products?q=FIND-1'))[0]).toBe('1235');
     });

     it('keeps the decimals of a tax rate of 100.00%', async () => {
       await newProduct(app, { code: 'TAX-100', priceCents: 500, taxRate: 10000 });
       expect(await cells('TAX-100')).toEqual(['5.00', '100.00%']);
     });
   });

   describe('the exact price elsewhere', () => {
     it('stays in the API, on the order and on the invoice', async () => {
       const product = await newProduct(app, { code: 'EXACT-1', priceCents: 123450, taxRate: 2000 });
       const listed = (await app.get('/api/products?q=EXACT-1')).json.products;
       expect(listed[0].priceCents).toBe(123450);

       // Two pieces, so the unit price and the line net are different cells.
       const order = await placedOrder(app, product.id, 2);
       const orderPage = (await app.get(`/orders/${order.id}`)).text;
       expect(orderPage).toContain('<td class="number">1234.50</td>');
       expect(orderPage).toMatch(/<dt>Total<\/dt>\s*<dd>2962\.80<\/dd>/);

       const invoice = (await app.post(`/api/orders/${order.id}/invoice`)).json;
       expect(invoice).toMatchObject({ netCents: 246900, taxCents: 49380, totalCents: 296280 });
       const invoicePage = (await app.get(`/invoices/${invoice.id}`)).text;
       expect(invoicePage).toContain('<td class="number">1234.50</td>');
       expect(invoicePage).toContain('<td class="number">2469.00</td>');
       expect(invoicePage).toMatch(/<dd>2962\.80<\/dd>/);
     });
   });
   ```

2. Run `bash scripts/test.sh`. Expected: fails in `test/products-price-display.test.ts` only, in the cases `R-123450`, `R-123449`, `R-10000` and `rounds in the search results too` (the page still shows the cents). The other cases pass already; they guard what must not change.
3. Implement in `src/products/routes.ts`:
   - change the import on line 4 to `import { formatCents, formatListPrice, parseHundredths } from '../shared/text.js';`
   - in `productsPage`, change the Price cell from `<td class="number">${formatCents(product.priceCents)}</td>` to `<td class="number">${formatListPrice(product.priceCents)}</td>`. The Tax cell keeps `formatCents(product.taxRate)`.
4. Run `bash scripts/test.sh`. Expected: passes. Run `npm run build`. Expected: passes.
5. Commit: `Show prices of 100.00 and more without cents on the products page (#160)`

## Acceptance criteria to tasks

| Criterion | Task | Test |
|---|---|---|
| 1. 100.00 and more in whole units, half up | 1, 2 | `text.test.ts`; `R-123450`, `R-123449`, `R-10000` |
| 2. Below 100.00 with cents | 1, 2 | `text.test.ts`; `R-9999`, `R-29` |
| 3. API returns `priceCents` 123450 | 2 | `the exact price elsewhere` |
| 4. Order and invoice line `1234.50`, exact totals | 2 | `the exact price elsewhere` |
