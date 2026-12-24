import { describe, expect, it } from 'vitest';
import { isLowStock } from '../src/products/store.js';

describe('isLowStock', () => {
  it('is true when stock is at or below a positive reorder level', () => {
    expect(isLowStock({ stock: 5, reorderLevel: 5 })).toBe(true);
    expect(isLowStock({ stock: 0, reorderLevel: 5 })).toBe(true);
  });

  it('is false when stock is above the reorder level', () => {
    expect(isLowStock({ stock: 6, reorderLevel: 5 })).toBe(false);
  });

  it('is never true for a reorder level of 0', () => {
    expect(isLowStock({ stock: 0, reorderLevel: 0 })).toBe(false);
  });
});
