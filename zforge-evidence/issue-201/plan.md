# Plan: show how many pieces lie in a warehouse (issue-201, #201)

Spec: `zforge-evidence/issue-201/spec.md`. Tier: medium.

One task: a web-only change to `warehousePage`. No new query, route, migration, style or documentation change.

## Task 1: show the sum of pieces on the warehouse page

Files:

- Test: `test/warehouses-page.test.ts`
- Change: `src/warehouses/pages.ts` (`warehousePage` only)

Acceptance criteria covered: 1, 2, 3, 4.

### Step 1: write the failing tests

Append to the end of `test/warehouses-page.test.ts`. It reuses the file's `startApp`, `TestApp`, `mainId`, `addProduct` and `setStock`; no new import is needed.

```ts
describe('warehouse page sum of pieces', () => {
  let app: TestApp;
  let main: number;
  let single: number;
  let empty: number;
  let zero: number;
  let big: number;
  let east: number;
  let west: number;
  let apple: number;

  async function addWarehouse(name: string): Promise<number> {
    const response = await app.post('/api/warehouses', { name, city: 'Town' });
    expect(response.status).toBe(201);
    return response.json.id;
  }

  /** Checks that the page says the sum exactly once, between its heading and its table. */
  async function expectSum(warehouseId: number, name: string, text: string): Promise<void> {
    const page = (await app.get(`/warehouses/${warehouseId}`)).text;
    const paragraph = `<p class="count">${text}</p>`;
    expect(page.split('class="count"').length - 1).toBe(1);
    expect(page).toContain(paragraph);
    expect(page).toContain(`<h1>${name}</h1>`);
    expect(page.indexOf(paragraph)).toBeGreaterThan(page.indexOf(`<h1>${name}</h1>`));
    expect(page.indexOf(paragraph)).toBeLessThan(page.indexOf('<div class="table">'));
  }

  beforeAll(async () => {
    app = await startApp();
    main = await mainId(app);
    single = await addWarehouse('Single');
    empty = await addWarehouse('Empty');
    zero = await addWarehouse('Zero');
    big = await addWarehouse('Big');
    east = await addWarehouse('East');
    west = await addWarehouse('West');

    apple = await addProduct(app, 'PS-A', 'Apple');
    const bolt = await addProduct(app, 'PS-B', 'Bolt');
    await setStock(app, apple, main, 4);
    await setStock(app, bolt, main, 8);
    await setStock(app, apple, single, 1);
    await setStock(app, bolt, single, 0);
    await setStock(app, bolt, zero, 0);
    await setStock(app, apple, big, 700);
    await setStock(app, bolt, big, 800);
    await setStock(app, apple, east, 4);
    await setStock(app, bolt, east, 6);
    await setStock(app, apple, west, 2);
  });
  afterAll(() => app.stop());

  it('says the sum of all quantities in the table (AC1)', async () => {
    await expectSum(main, 'Main', '12 pieces');
  });

  it('writes a large sum as plain digits (AC1)', async () => {
    await expectSum(big, 'Big', '1500 pieces');
  });

  it('says 1 piece for a sum of one (AC2)', async () => {
    await expectSum(single, 'Single', '1 piece');
  });

  it('says 0 pieces with no product rows and with only rows of quantity 0 (AC3)', async () => {
    await expectSum(empty, 'Empty', '0 pieces');
    await expectSum(zero, 'Zero', '0 pieces');
  });

  it('shows the new sums of source and destination after a move (AC4)', async () => {
    await expectSum(east, 'East', '10 pieces');
    await expectSum(west, 'West', '2 pieces');
    const response = await app.form(`/warehouses/${east}/transfers`, {
      productId: String(apple),
      toWarehouseId: String(west),
      quantity: '3',
    });
    expect(response.status).toBe(303);
    await expectSum(east, 'East', '7 pieces');
    await expectSum(west, 'West', '5 pieces');
  });
});
```

### Step 2: run the tests and see them fail

Run: `bash scripts/test.sh`

Expected: the type check passes, then the run fails in the test step. The five tests of `warehouse page sum of pieces` fail (the page has no `class="count"` paragraph, so the count is 0 instead of 1); every other test passes.

### Step 3: implement

In `src/warehouses/pages.ts`, inside `warehousePage`, add after the `movable` line:

```ts
  const total = products.reduce((sum, p) => sum + p.quantity, 0);
  const count = total === 1 ? '1 piece' : `${total} pieces`;
```

and change the start of the content passed to `layout` from

```ts
    html`<div class="table">
        <table>
          <thead><tr><th>Code</th><th>Name</th><th class="number">Quantity</th></tr></thead>
```

to

```ts
    html`<p class="count">${count}</p>
      <div class="table">
        <table>
          <thead><tr><th>Code</th><th>Name</th><th class="number">Quantity</th></tr></thead>
```

The rest of the function stays as it is.

### Step 4: run the tests and the build

Run: `bash scripts/test.sh`

Expected: passes (type check, all tests, invoice service tests).

Run: `npm run build`

Expected: passes.

### Step 5: commit

```
git add src/warehouses/pages.ts test/warehouses-page.test.ts
git commit -m "Show how many pieces lie in a warehouse (#201)" -m "Co-Authored-By: Claude Sonnet 5.6 <noreply@anthropic.com>"
```
