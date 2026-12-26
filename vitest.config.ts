import { defineConfig } from 'vitest/config';

const shared = {
  globalSetup: ['test/helpers/require-database.ts'],
  testTimeout: 20_000,
  hookTimeout: 30_000,
};

/**
 * The route tests that use the session of the helper. The staff run repeats them with a staff session.
 * Tests that make their own accounts and sessions, or ask only open routes, would give the same result twice.
 */
const STAFF_FILES = [
  'product-stock',
  'products-search',
  'returns-api',
  'returns-print',
  'returns-refund',
  'returns-report',
  'returns-rows',
  'returns-web-refund-refusals',
  'returns-web',
  'stock-report',
  'transfers',
  'warehouse-fixtures',
  'warehouses-page',
  'warehouses',
  'invoice-service-down',
  'invoices',
  'low-stock',
  'me',
  'order-emails',
  'order-page-warehouse',
  'order-warehouse',
  'orders-csv',
  'orders',
  'remove-line',
  'price-list-pages',
  'price-lists',
  'catalogue',
  'customer-page',
  'emails',
].map((name) => `test/${name}.test.ts`);

// Each project states its role, so no value exported in a shell or in CI can change the admin run.
export default defineConfig({
  test: {
    projects: [
      {
        extends: true,
        test: {
          name: 'admin',
          include: ['test/**/*.test.ts'],
          env: { ZFORGE_TEST_ROLE: 'admin' },
          ...shared,
        },
      },
      {
        extends: true,
        test: {
          name: 'staff',
          include: STAFF_FILES,
          env: { ZFORGE_TEST_ROLE: 'staff' },
          ...shared,
        },
      },
    ],
  },
});
