import { describe, expect, it } from 'vitest';
import { readCustomerCsv } from '../src/customers/import.js';

const HEADER = 'name,email,addressLine1,addressLine2,city,postcode,country';
const read = (text: string) => readCustomerCsv(Buffer.from(text));

describe('reading a customer list', () => {
  it('numbers rows by the physical line on which they start and ignores empty lines', () => {
    expect(read(`${HEADER}\na,b\n\n"x\ny",z\nlast,\n`)).toEqual([
      { line: 2, fields: ['a', 'b'] },
      { line: 4, fields: ['x\ny', 'z'] },
      { line: 6, fields: ['last', ''] },
    ]);
  });

  it('reads quoted commas and doubled quotes, a byte order mark, CRLF and no final line end', () => {
    expect(read(`\uFEFF${HEADER}\r\n"Barton, Hill & Sons","The ""Nail"" Shop",Müller,12" pipe\r\n\r\na,"b"`)).toEqual([
      { line: 2, fields: ['Barton, Hill & Sons', 'The "Nail" Shop', 'Müller', '12" pipe'] },
      { line: 4, fields: ['a', 'b'] },
    ]);
  });

  it('accepts a file with the header only', () => {
    expect(read(HEADER)).toEqual([]);
  });

  it.each([
    ['', 'The first line must be'],
    ['name,email\na,b\n', 'The first line must be'],
    [`${HEADER}\n"open,b\n`, 'Line 2: a quoted field is not closed'],
    [`${HEADER}\na\n"a"b,c\n`, 'Line 3: a quoted field is followed by other text'],
  ])('refuses %j', (text, message) => {
    expect(() => read(text)).toThrow(message);
  });

  it('refuses bytes that are not UTF-8', () => {
    const bytes = Buffer.concat([Buffer.from(`${HEADER}\n`), Buffer.from([0x4d, 0xfc, 0x0a])]);
    expect(() => readCustomerCsv(bytes)).toThrow('The file is not UTF-8');
  });
});
