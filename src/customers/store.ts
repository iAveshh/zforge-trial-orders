import type pg from 'pg';
import { invalid, notFound } from '../http/errors.js';
import { MAX_ID, readText, readWhole, type Fields } from '../http/input.js';

export interface NewCustomer {
  name: string;
  email: string;
  phone: string;
  addressLine1: string;
  addressLine2: string;
  city: string;
  postcode: string;
  country: string;
}

export interface Customer extends NewCustomer {
  id: number;
  /** The price list of the customer, or null when it has none. */
  priceListId: number | null;
}

const COLUMNS = `id, name, email, phone, address_line1 AS "addressLine1", address_line2 AS "addressLine2",
  city, postcode, country, price_list_id AS "priceListId"`;

/** The price list of a request: null removes it. Only a value that is not a whole number is refused here. */
export function readPriceListId(fields: Fields): number | null {
  if (fields.priceListId === null) return null;
  return readWhole(fields, 'priceListId', 'Price list', { max: Number.MAX_SAFE_INTEGER });
}

function isForeignKeyViolation(error: unknown): boolean {
  return typeof error === 'object' && error !== null && Reflect.get(error, 'code') === '23503';
}

/** Gives a customer a price list, or removes it with null, and returns the customer. */
export async function setCustomerPriceList(
  pool: pg.Pool,
  id: number,
  priceListId: number | null,
): Promise<Customer> {
  if (id < 1 || id > MAX_ID) throw notFound('Customer');
  if (priceListId !== null && (priceListId < 1 || priceListId > MAX_ID)) throw notFound('Price list');
  try {
    const result = await pool.query(`UPDATE customers SET price_list_id = $2 WHERE id = $1 RETURNING ${COLUMNS}`, [
      id,
      priceListId,
    ]);
    if (!result.rows[0]) throw notFound('Customer');
    return result.rows[0];
  } catch (error) {
    if (isForeignKeyViolation(error)) throw notFound('Price list');
    throw error;
  }
}

export function readCustomer(fields: Fields): NewCustomer {
  const email = readText(fields, 'email', 'Email');
  if (!/^[^\s@]+@[^\s@]+$/.test(email)) throw invalid('Email must be an address such as name@example.com');
  return {
    name: readText(fields, 'name', 'Name'),
    email,
    phone: readText(fields, 'phone', 'Phone', { max: 40, optional: true }),
    addressLine1: readText(fields, 'addressLine1', 'Address line 1'),
    addressLine2: readText(fields, 'addressLine2', 'Address line 2', { optional: true }),
    city: readText(fields, 'city', 'City', { max: 100 }),
    postcode: readText(fields, 'postcode', 'Postcode', { max: 20 }),
    country: readText(fields, 'country', 'Country', { max: 100 }),
  };
}

export type CustomerSort = 'name' | 'city';

/** Fixed ORDER BY texts: nothing of a request ever becomes part of the SQL. */
const ORDER_BY: Record<CustomerSort, string> = {
  name: 'name, id',
  city: 'lower(city), name, id',
};

export async function listCustomers(pool: pg.Pool, sort: CustomerSort = 'name'): Promise<Customer[]> {
  return (await pool.query(`SELECT ${COLUMNS} FROM customers ORDER BY ${ORDER_BY[sort]}`)).rows;
}

/** The city of each customer of the ids; a customer that does not exist has no entry. */
export async function citiesOf(pool: pg.Pool, ids: number[]): Promise<Map<number, string>> {
  const cities = new Map<number, string>();
  const unique = [...new Set(ids)];
  if (unique.length === 0) return cities;
  const result = await pool.query('SELECT id, city FROM customers WHERE id = ANY($1::int[])', [unique]);
  for (const row of result.rows) cities.set(row.id, row.city);
  return cities;
}

export async function findCustomer(pool: pg.Pool, id: number): Promise<Customer | undefined> {
  return (await pool.query(`SELECT ${COLUMNS} FROM customers WHERE id = $1`, [id])).rows[0];
}

/** The internal note of a customer, or '' when it has none. Only the staff customer page reads it. */
export async function findCustomerNote(pool: pg.Pool, id: number): Promise<string> {
  const result = await pool.query('SELECT note FROM customers WHERE id = $1', [id]);
  return result.rows[0]?.note ?? '';
}

/** Saves the internal note of a customer; the text is checked by the route. Only the note column changes. */
export async function setCustomerNote(pool: pg.Pool, id: number, note: string): Promise<void> {
  if (id < 1 || id > MAX_ID) throw notFound('Customer');
  const result = await pool.query('UPDATE customers SET note = $2 WHERE id = $1 RETURNING id', [id, note]);
  if (!result.rows[0]) throw notFound('Customer');
}

export async function addCustomer(db: pg.Pool | pg.PoolClient, customer: NewCustomer): Promise<Customer> {
  const result = await db.query(
    `INSERT INTO customers (name, email, address_line1, address_line2, city, postcode, country, phone)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8) RETURNING ${COLUMNS}`,
    [
      customer.name,
      customer.email,
      customer.addressLine1,
      customer.addressLine2,
      customer.city,
      customer.postcode,
      customer.country,
      customer.phone,
    ],
  );
  return result.rows[0];
}
