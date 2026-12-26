// Made-up data to try the application with.
import type pg from 'pg';
import { addCustomer, listCustomers } from './customers/store.js';
import { addLine, createOrder, listOrders, placeOrder, shipOrder } from './orders/store.js';
import { addProduct, listProducts } from './products/store.js';

const product = (code: string, name: string, priceCents: number, stock: number, weightGrams: number) => ({
  code,
  name,
  priceCents,
  taxRate: 2000,
  stock,
  reorderLevel: 10,
  weightGrams,
});

const PRODUCTS = [
  product('BOLT-M6', 'Hex bolt M6, box of 100', 640, 120, 900),
  product('NUT-M6', 'Hex nut M6, box of 100', 310, 150, 400),
  product('BRK-90', 'Angle bracket 90 degrees', 185, 300, 120),
  product('GLV-L', 'Work gloves, large', 455, 8, 140),
  product('TAPE-50', 'Packing tape 50 mm', 120, 500, 260),
  { ...product('MAN-EN', 'Fitting handbook', 1500, 25, 350), taxRate: 0 },
];

const customer = (name: string, email: string, addressLine1: string, city: string, postcode: string) => ({
  name,
  email,
  phone: '',
  addressLine1,
  addressLine2: '',
  city,
  postcode,
  country: 'United Kingdom',
});

const CUSTOMERS = [
  customer('Harbour Hardware', 'orders@harbour.example.com', '1 Quay Street', 'Portmouth', 'PM1 2AB'),
  customer('Mill Lane Stores', 'buying@milllane.example.com', '14 Mill Lane', 'Eastford', 'EF3 4CD'),
  customer('Northgate Builders', 'accounts@northgate.example.com', '8 North Gate', 'Kingsbridge', 'KB5 6EF'),
];

/** Adds what is missing. The example orders are added only when their customers have none. */
export async function seed(pool: pg.Pool): Promise<void> {
  const codes = new Set((await listProducts(pool)).map((existing) => existing.code));
  for (const wanted of PRODUCTS) if (!codes.has(wanted.code)) await addProduct(pool, wanted);
  const emails = new Set((await listCustomers(pool)).map((existing) => existing.email));
  for (const wanted of CUSTOMERS) if (!emails.has(wanted.email)) await addCustomer(pool, wanted);

  const products = await listProducts(pool);
  const customers = await listCustomers(pool);
  const customerIds = CUSTOMERS.map((wanted) => customers.find((existing) => existing.email === wanted.email)!.id);
  if ((await listOrders(pool)).some((order) => customerIds.includes(order.customerId))) return;

  const order = async (customerIndex: number, note: string, lines: [string, number][]) => {
    const created = await createOrder(pool, customerIds[customerIndex]!, note);
    for (const [code, quantity] of lines) {
      await addLine(pool, created.id, products.find((existing) => existing.code === code)!.id, quantity);
    }
    return created.id;
  };

  const shipped = await order(0, 'Deliver to the yard', [['BOLT-M6', 5], ['NUT-M6', 5]]);
  await placeOrder(pool, shipped);
  await shipOrder(pool, shipped, 'Northern Freight', 'NF-000123');
  await placeOrder(pool, await order(1, '', [['BRK-90', 40], ['MAN-EN', 2]]));
  await order(2, 'Waiting for the site address', [['TAPE-50', 24]]);
}
