import { describe, expect, it } from 'vitest';
import { isEan13, readBarcode } from '../src/products/barcode.js';

describe('isEan13', () => {
  it.each(['4006381333931', '5901234123457', '9780306406157', '0012345678905', '0000000000000'])('accepts %s', (code) => {
    expect(isEan13(code)).toBe(true);
  });

  it.each([
    '4006381333932',
    '400638133393',
    '40063813339310',
    '400638133393a',
    '4006381 33931',
    '４００６３８１３３３９３１',
    '',
  ])('refuses %j', (code) => {
    expect(isEan13(code)).toBe(false);
  });
});

describe('readBarcode', () => {
  it('trims surrounding spaces and keeps leading zeros', () => {
    expect(readBarcode({ barcode: ' 0012345678905 ' })).toBe('0012345678905');
  });

  it.each([{}, { barcode: null }, { barcode: '' }, { barcode: '   ' }])('gives null for %j', (fields) => {
    expect(readBarcode(fields)).toBeNull();
  });

  it.each([4006381333931, true, '4006381333932', 'abc'])('refuses %j', (barcode) => {
    expect(() => readBarcode({ barcode })).toThrow(expect.objectContaining({ status: 400, code: 'invalid_input' }));
  });
});
