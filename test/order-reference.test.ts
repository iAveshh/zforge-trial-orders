import { expect, it } from 'vitest';
import { orderReference } from './helpers/order-reference.js';

it('gives each order its own reference', () => {
  expect(orderReference()).not.toBe(orderReference());
});
