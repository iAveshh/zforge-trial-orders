import { invalid } from './errors.js';

export type Fields = Record<string, unknown>;

/** The largest id an integer column holds. */
export const MAX_ID = 2_147_483_647;

/** A trimmed line of text. With optional set, it may be empty or left out. */
export function readText(
  fields: Fields,
  key: string,
  label: string,
  { max = 200, optional = false }: { max?: number; optional?: boolean } = {},
): string {
  const value = fields[key] ?? '';
  if (typeof value !== 'string') throw invalid(`${label} must be text`);
  const text = value.trim();
  if (!text && !optional) throw invalid(`${label} is required`);
  if (text.length > max) throw invalid(`${label} is too long (at most ${max} characters)`);
  if (text.includes('\u0000')) throw invalid(`${label} has a character that is not allowed`);
  return text;
}

/** A whole number. Without min, the limit is the same on both sides of zero. */
export function readWhole(
  fields: Fields,
  key: string,
  label: string,
  { max, min = -max }: { max: number; min?: number },
): number {
  const value = fields[key];
  if (typeof value !== 'number' || !Number.isInteger(value)) throw invalid(`${label} must be a whole number`);
  if (value > max) throw invalid(`${label} must be at most ${max}`);
  if (value < min) throw invalid(`${label} must be at least ${min}`);
  return value;
}

/** The number in a form field, or NaN, which readWhole refuses. */
export function formWhole(value: unknown): number {
  return typeof value === 'string' && /^-?\d{1,10}$/.test(value.trim()) ? Number(value) : Number.NaN;
}
