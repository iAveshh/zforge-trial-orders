import { describe, expect, it } from 'vitest';
import { isOverdue } from '../src/orders/pages.js';

describe('isOverdue: a placed order past its delivery date', () => {
  const today = '2026-12-25';

  it("is overdue when a placed order's delivery date is before today", () => {
    expect(isOverdue({ status: 'placed', deliveryDate: '2026-12-24' }, today)).toBe(true);
  });

  it('is not overdue on the delivery date itself', () => {
    expect(isOverdue({ status: 'placed', deliveryDate: '2026-12-25' }, today)).toBe(false);
  });

  it('is not overdue when the delivery date is after today', () => {
    expect(isOverdue({ status: 'placed', deliveryDate: '2026-12-26' }, today)).toBe(false);
  });

  it('is not overdue without a delivery date', () => {
    expect(isOverdue({ status: 'placed', deliveryDate: null }, today)).toBe(false);
  });

  it('is not overdue for a draft, even with a past date', () => {
    expect(isOverdue({ status: 'draft', deliveryDate: '2020-01-01' }, today)).toBe(false);
  });

  it('is not overdue for a shipped order, even with a past date', () => {
    expect(isOverdue({ status: 'shipped', deliveryDate: '2020-01-01' }, today)).toBe(false);
  });

  it('is not overdue for a cancelled order, even with a past date', () => {
    expect(isOverdue({ status: 'cancelled', deliveryDate: '2020-01-01' }, today)).toBe(false);
  });
});
