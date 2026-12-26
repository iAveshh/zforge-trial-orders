import { describe, expect, it } from 'vitest';
import { shippingZone } from '../src/shared/shipping-zone.js';

describe('shipping zone', () => {
  it.each([
    ['United Kingdom', 'PM1 2AB', 'Local'],
    [' united kingdom ', 'sp2 1aa', 'Local'],
    ['United Kingdom', 'EF3 4CD', 'National'],
    ['Germany', '47533', 'Abroad'],
  ])('%s %s is %s', (country, postcode, zone) => {
    expect(shippingZone(country, postcode)).toBe(zone);
  });
});
