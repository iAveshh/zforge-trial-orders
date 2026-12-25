import { describe, expect, it } from 'vitest';
import { ordersPage } from '../src/orders/pages.js';
import type { ListedOrderRow } from '../src/orders/sort.js';

function order(id: number): ListedOrderRow {
  return {
    id,
    customerId: id,
    customerName: `Customer ${id}`,
    status: 'draft',
    deliveryDate: null,
    note: '',
    discountCode: null,
    source: 'phone',
    createdAt: new Date('2026-12-01T10:00:00Z'),
    placedAt: null,
    warehouseId: null,
    warehouseName: null,
    totals: { netCents: 100, taxCents: 0, totalCents: 100 },
    lineCount: 0,
    customerCity: '',
    invoiceState: 'none',
  };
}

const twoOrders = [order(1), order(2)];

/** The hrefs of the page links: the link texts Next, Previous and First page, in the page. */
function pageLinks(text: string) {
  const links = new Map<string, string>();
  for (const [, href, label] of text.matchAll(/<a href="([^"]*)">(Next|Previous|First page)<\/a>/g)) {
    links.set(label!, href!);
  }
  return links;
}

const paging = (page: number | null, lastPageNumber: number, query: string) => ({
  page,
  lastPage: lastPageNumber,
  query: new URLSearchParams(query),
});

describe('ordersPage paging links', () => {
  it('links Next and Previous from the middle page, keeping the other parameters', () => {
    const links = pageLinks(ordersPage(twoOrders, false, paging(2, 3, 'sort=total&page=2')).text);
    expect(links.get('Next')).toBe('/orders?sort=total&amp;page=3');
    expect(links.get('Previous')).toBe('/orders?sort=total');
    expect(links.has('First page')).toBe(false);
  });

  it('links Next from the first page with no Previous link', () => {
    const links = pageLinks(ordersPage(twoOrders, false, paging(1, 3, '')).text);
    expect(links.get('Next')).toBe('/orders?page=2');
    expect(links.has('Previous')).toBe(false);
  });

  it('links Previous from the last page with no Next link', () => {
    const links = pageLinks(ordersPage(twoOrders, false, paging(3, 3, 'page=3')).text);
    expect(links.get('Previous')).toBe('/orders?page=2');
    expect(links.has('Next')).toBe(false);
  });

  it('shows neither Next nor Previous on a single page', () => {
    const links = pageLinks(ordersPage(twoOrders, false, paging(1, 1, '')).text);
    expect(links.size).toBe(0);
  });

  it('shows an empty table past the last page, with Previous to the last page and First page', () => {
    const text = ordersPage(twoOrders, false, paging(4, 3, 'page=4')).text;
    const links = pageLinks(text);
    expect(text).not.toContain('<td class="name">');
    expect(links.get('Previous')).toBe('/orders?page=3');
    expect(links.get('First page')).toBe('/orders');
    expect(links.has('Next')).toBe(false);
  });

  it('shows an empty table for an invalid page, with First page keeping the other parameters', () => {
    const text = ordersPage(twoOrders, false, paging(null, 3, 'sort=total&page=abc')).text;
    const links = pageLinks(text);
    expect(text).not.toContain('<td class="name">');
    expect(links.get('First page')).toBe('/orders?sort=total');
    expect(links.has('Next')).toBe(false);
    expect(links.has('Previous')).toBe(false);
  });

  it('shows no First page link on page 1 with no orders', () => {
    const text = ordersPage([], false, paging(1, 1, '')).text;
    expect(text).not.toContain('<td class="name">');
    expect(pageLinks(text).has('First page')).toBe(false);
  });

  it('keeps the page out of the header sort links', () => {
    const text = ordersPage(twoOrders, false, paging(2, 3, 'sort=total&page=2')).text;
    for (const key of ['customer', 'date', 'total']) {
      expect(text).toContain(`href="/orders?sort=${key}"`);
    }
    expect(text).not.toMatch(/<th[^>]*><a href="[^"]*page=/);
  });

  it('shows the paging links after the table', () => {
    const text = ordersPage(twoOrders, false, paging(1, 3, '')).text;
    expect(text.indexOf('>Next</a>')).toBeGreaterThan(text.indexOf('</table>'));
  });
});
