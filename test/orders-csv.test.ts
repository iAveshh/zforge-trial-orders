import { describe, expect, it } from 'vitest';
import { csvField, csvLine } from '../src/orders/csv.js';
import { formatCents } from '../src/shared/text.js';

/** Splits one CSV row (RFC 4180) back into its fields. */
function parseRow(row: string): string[] {
  const fields: string[] = [];
  let field = '';
  let quoted = false;
  for (let index = 0; index < row.length; index += 1) {
    const char = row[index]!;
    if (quoted) {
      if (char === '"' && row[index + 1] === '"') {
        field += '"';
        index += 1;
      } else if (char === '"') {
        quoted = false;
      } else {
        field += char;
      }
    } else if (char === '"') {
      quoted = true;
    } else if (char === ',') {
      fields.push(field);
      field = '';
    } else {
      field += char;
    }
  }
  fields.push(field);
  return fields;
}

describe('csv', () => {
  it('leaves a plain value unchanged', () => {
    expect(csvField('Harbour Hardware')).toBe('Harbour Hardware');
    expect(csvField('')).toBe('');
  });

  it('does not change a leading =', () => {
    expect(csvField('=SUM(A1)')).toBe('=SUM(A1)');
  });

  it('quotes a comma, a quote, a carriage return and a line feed', () => {
    expect(csvField('Smith, J')).toBe('"Smith, J"');
    expect(csvField('say "hi"')).toBe('"say ""hi"""');
    expect(csvField('a\nb')).toBe('"a\nb"');
    expect(csvField('a\rb')).toBe('"a\rb"');
  });

  it('ends each line with CRLF and quotes the fields that need it', () => {
    expect(csvLine(['a', 'b,c'])).toBe('a,"b,c"\r\n');
  });

  it('parses back the tricky values', () => {
    const values = ['Smith, J', 'say "hi"', 'line one\r\nline two', '=SUM(A1)'];
    const row = csvLine(values);
    expect(parseRow(row.slice(0, -2))).toEqual(values);
  });

  it('formats an order with no lines as 7.50', () => {
    expect(formatCents(750)).toBe('7.50');
  });
});
