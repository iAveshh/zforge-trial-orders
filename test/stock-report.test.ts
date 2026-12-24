import { describe, expect, it } from 'vitest';
import { buildStockRows } from '../src/reports/store.js';
import type { Warehouse } from '../src/warehouses/store.js';

const warehouses: Warehouse[] = [
  { id: 1, name: 'Main', city: 'Millbrook' },
  { id: 2, name: 'North', city: 'Eastford' },
];

describe('stock report rows', () => {
  it('gives a product with no stock row for a warehouse quantity 0 in that column', () => {
    const rows = buildStockRows(warehouses, [
      { productId: 10, code: 'A', name: 'Alpha', reorderLevel: 0, warehouseId: 1, quantity: 7 },
    ]);
    expect(rows).toHaveLength(1);
    expect(rows[0]!.quantities).toEqual([7, 0]);
  });

  it('computes the Total as the sum over warehouses', () => {
    const rows = buildStockRows(warehouses, [
      { productId: 10, code: 'A', name: 'Alpha', reorderLevel: 0, warehouseId: 1, quantity: 4 },
      { productId: 10, code: 'A', name: 'Alpha', reorderLevel: 0, warehouseId: 2, quantity: 6 },
    ]);
    expect(rows[0]!.total).toBe(10);
    expect(rows[0]!.quantities).toEqual([4, 6]);
  });

  it('places quantities by warehouse id, not by array position', () => {
    const rows = buildStockRows(warehouses, [
      { productId: 10, code: 'A', name: 'Alpha', reorderLevel: 0, warehouseId: 2, quantity: 3 },
    ]);
    expect(rows[0]!.quantities).toEqual([0, 3]);
  });

  it('sorts low products before every unmarked product, keeping code order within each group', () => {
    // Input is in code order, as the SQL ORDER BY p.code returns it.
    const rows = buildStockRows(warehouses, [
      { productId: 1, code: 'A-FINE', name: 'Fine', reorderLevel: 5, warehouseId: 1, quantity: 50 },
      { productId: 2, code: 'B-LOW', name: 'Low one', reorderLevel: 10, warehouseId: 1, quantity: 4 },
      { productId: 3, code: 'C-LOW', name: 'Low two', reorderLevel: 10, warehouseId: 2, quantity: 2 },
      { productId: 4, code: 'D-FINE', name: 'Fine too', reorderLevel: 0, warehouseId: 1, quantity: 0 },
    ]);
    expect(rows.map((r) => r.code)).toEqual(['B-LOW', 'C-LOW', 'A-FINE', 'D-FINE']);
    expect(rows.map((r) => r.low)).toEqual([true, true, false, false]);
  });

  it('does not mark a product with reorder level 0 and Total 0', () => {
    const rows = buildStockRows(warehouses, [
      { productId: 5, code: 'Z', name: 'Zero', reorderLevel: 0, warehouseId: 1, quantity: 0 },
    ]);
    expect(rows[0]!.low).toBe(false);
  });

  it('gives a product with no stock rows all-zero cells, from a null warehouseId', () => {
    const rows = buildStockRows(warehouses, [
      { productId: 6, code: 'N', name: 'None yet', reorderLevel: 0, warehouseId: null, quantity: 0 },
    ]);
    expect(rows[0]!.quantities).toEqual([0, 0]);
    expect(rows[0]!.total).toBe(0);
  });
});
