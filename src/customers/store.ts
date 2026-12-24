import type pg from 'pg';
import { invalid } from '../http/errors.js';
import { readText, type Fields } from '../http/input.js';

export interface NewCustomer {
  name: string;
  email: string;
  addressLine1: string;
  addressLine2: string;
  city: string;
  postcode: string;
  country: string;
}

export interface Customer extends NewCustomer {
  id: number;
}

const COLUMNS = `id, name, email, address_line1 AS "addressLine1", address_line2 AS "addressLine2",
  city, postcode, country`;

export function readCustomer(fields: Fields): NewCustomer {
  const email = readText(fields, 'email', 'Email');
  if (!/^[^\s@]+@[^\s@]+$/.test(email)) throw invalid('Email must be an address such as name@example.com');
  return {
    name: readText(fields, 'name', 'Name'),
    email,
    addressLine1: readText(fields, 'addressLine1', 'Address line 1'),
    addressLine2: readText(fields, 'addressLine2', 'Address line 2', { optional: true }),
    city: readText(fields, 'city', 'City', { max: 100 }),
    postcode: readText(fields, 'postcode', 'Postcode', { max: 20 }),
    country: readText(fields, 'country', 'Country', { max: 100 }),
  };
}

export async function listCustomers(pool: pg.Pool): Promise<Customer[]> {
  return (await pool.query(`SELECT ${COLUMNS} FROM customers ORDER BY name, id`)).rows;
}

export async function findCustomer(pool: pg.Pool, id: number): Promise<Customer | undefined> {
  return (await pool.query(`SELECT ${COLUMNS} FROM customers WHERE id = $1`, [id])).rows[0];
}

export async function addCustomer(pool: pg.Pool, customer: NewCustomer): Promise<Customer> {
  const result = await pool.query(
    `INSERT INTO customers (name, email, address_line1, address_line2, city, postcode, country)
     VALUES ($1, $2, $3, $4, $5, $6, $7) RETURNING ${COLUMNS}`,
    [
      customer.name,
      customer.email,
      customer.addressLine1,
      customer.addressLine2,
      customer.city,
      customer.postcode,
      customer.country,
    ],
  );
  return result.rows[0];
}
