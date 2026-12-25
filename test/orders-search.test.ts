import { describe, expect, it } from 'vitest';
import { escapeLike, parseCustomerSearch } from '../src/orders/search.js';

describe('customer search text', () => {
  it('reads the customer parameter', () => {
    expect(parseCustomerSearch(new URLSearchParams('customer=mill'))).toBe('mill');
  });

  it('trims the text', () => {
    expect(parseCustomerSearch(new URLSearchParams('customer=%20%20Mill%20'))).toBe('Mill');
  });

  it('is empty when the parameter is missing or holds only spaces', () => {
    expect(parseCustomerSearch(new URLSearchParams(''))).toBe('');
    expect(parseCustomerSearch(new URLSearchParams('customer=%20%20'))).toBe('');
  });

  it('uses the first value when the parameter is repeated', () => {
    expect(parseCustomerSearch(new URLSearchParams('customer=mill&customer=ann'))).toBe('mill');
  });

  it('escapes the LIKE wildcards and the escape character', () => {
    expect(escapeLike('50%_off\\x')).toBe('50\\%\\_off\\\\x');
  });
});
