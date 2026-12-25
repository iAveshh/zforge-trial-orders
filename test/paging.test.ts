import { describe, expect, it } from 'vitest';
import { PAGE_SIZE, lastPage, pageOf, parsePage } from '../src/orders/paging.js';

describe('parsePage', () => {
  it('reads the first page when the page is missing', () => {
    expect(parsePage(new URLSearchParams(''))).toBe(1);
    expect(parsePage(new URLSearchParams('sort=total'))).toBe(1);
  });

  it('reads a whole page number', () => {
    expect(parsePage(new URLSearchParams('page=1'))).toBe(1);
    expect(parsePage(new URLSearchParams('page=2'))).toBe(2);
    expect(parsePage(new URLSearchParams('page=120'))).toBe(120);
  });

  it.each([
    ['zero', 'page=0'],
    ['minus one', 'page=-1'],
    ['a leading zero', 'page=01'],
    ['a plus sign', 'page=+2'],
    ['a decimal', 'page=2.0'],
    ['an exponent', 'page=1e2'],
    ['text', 'page=abc'],
    ['empty', 'page='],
    ['repeated', 'page=2&page=3'],
    ['above the safe integer range', 'page=9007199254740993'],
  ])('refuses a page that is %s', (_name, query) => {
    expect(parsePage(new URLSearchParams(query))).toBeNull();
  });
});

describe('lastPage', () => {
  it('is 1 for no rows and for up to one page of rows', () => {
    expect(lastPage(0)).toBe(1);
    expect(lastPage(1)).toBe(1);
    expect(lastPage(50)).toBe(1);
  });

  it('counts a partial page as a page', () => {
    expect(lastPage(51)).toBe(2);
    expect(lastPage(120)).toBe(3);
  });
});

describe('pageOf', () => {
  it('uses pages of PAGE_SIZE rows', () => {
    expect(PAGE_SIZE).toBe(50);
    const rows = Array.from({ length: 120 }, (_, index) => index + 1);
    expect(pageOf(rows, 1)).toHaveLength(50);
    expect(pageOf(rows, 1)[0]).toBe(1);
    expect(pageOf(rows, 3)).toHaveLength(20);
    expect(pageOf(rows, 3)[0]).toBe(101);
  });

  it('is empty past the last page', () => {
    expect(pageOf([1, 2, 3], 2)).toEqual([]);
  });
});
