import { describe, expect, it } from 'vitest';
import { parseImportCsv } from '../src/price-lists/import.js';

const HEADER = 'code,price\n';

/** The parse of a header and one data line. */
function parseLine(line: string) {
  return parseImportCsv(`${HEADER}${line}\n`);
}

describe('price list import: the file', () => {
  it('accepts a byte order mark and CRLF line ends, and adds no empty line for the final break', () => {
    const result = parseImportCsv('\uFEFFcode,price\r\nBOLT-M6,5.90\r\nNUT-M6,0.5\r\n');
    expect(result).toEqual({
      rows: [
        { line: 2, code: 'BOLT-M6', priceCents: 590 },
        { line: 3, code: 'NUT-M6', priceCents: 50 },
      ],
      errors: [],
    });
  });

  it('accepts a header with spaces around it', () => {
    expect(parseImportCsv('  code,price  \nA,1\n')).toEqual({
      rows: [{ line: 2, code: 'A', priceCents: 100 }],
      errors: [],
    });
  });

  it('gives an empty result for a header only', () => {
    expect(parseImportCsv(HEADER)).toEqual({ rows: [], errors: [] });
  });

  it('refuses a first line that is not the header, on line 1', () => {
    const result = parseImportCsv('code,cost\nA,1\n');
    expect(result.errors).toEqual([{ line: 1, reason: expect.any(String) }]);
  });

  it('refuses a file with no header at all', () => {
    expect(parseImportCsv('').errors).toEqual([{ line: 1, reason: expect.any(String) }]);
  });
});

describe('price list import: prices', () => {
  it.each([
    ['5.90', 590],
    ['5', 500],
    ['0.5', 50],
    ['100000.00', 10_000_000],
    ['0', 0],
    ['007.1', 710],
  ])('reads the price %s as %i cents', (text, cents) => {
    expect(parseLine(`A,${text}`)).toEqual({ rows: [{ line: 2, code: 'A', priceCents: cents }], errors: [] });
  });

  it.each([
    ['above 100000.00', '100000.01'],
    ['negative', '-1'],
    ['in exponent form', '1e2'],
    ['with three decimals', '1.234'],
    ['with nine whole digits', '000000001.5'],
    ['with a thousands separator', '1,000'],
    ['with a space before', ' 5.90'],
    ['with a space after', '5.90 '],
    ['not a number', 'abc'],
    ['empty', ''],
  ])('refuses a price %s (%s)', (_label, text) => {
    const result = parseLine(`A,${text}`);
    expect(result.rows).toEqual([]);
    expect(result.errors).toEqual([{ line: 2, reason: expect.any(String) }]);
  });
});

describe('price list import: quoted codes', () => {
  it('reads a quoted code with a comma in it', () => {
    expect(parseLine('"BOLT,M6",5.90').rows).toEqual([{ line: 2, code: 'BOLT,M6', priceCents: 590 }]);
  });

  it('reads a doubled quote inside a quoted code as one quote', () => {
    expect(parseLine('"A""B",1').rows).toEqual([{ line: 2, code: 'A"B', priceCents: 100 }]);
  });

  it('trims the spaces inside the quotes', () => {
    expect(parseLine('"  BOLT  ",5').rows).toEqual([{ line: 2, code: 'BOLT', priceCents: 500 }]);
  });
});

describe('price list import: bad lines', () => {
  it.each([
    ['an unclosed quote', '"BOLT,5'],
    ['a quote not followed by a comma', '"BOLT"x,5'],
    ['a quote inside an unquoted code', 'BO"LT,5'],
    ['a quote in the price field', 'BOLT,"5"'],
    ['a third field', 'BOLT,5,9'],
    ['no comma', 'BOLT'],
    ['an empty line', ''],
    ['a spaces-only line', '   '],
    ['an empty code', ',5'],
    ['a spaces-only code', '   ,5'],
    ['an empty quoted code', '"",5'],
    ['a code longer than 40 characters', `${'x'.repeat(41)},5`],
    ['a code with a zero byte', 'BO\u0000LT,5'],
  ])('refuses a line with %s', (_label, line) => {
    const result = parseLine(line);
    expect(result.rows).toEqual([]);
    expect(result.errors).toEqual([{ line: 2, reason: expect.any(String) }]);
  });

  it('accepts a code of exactly 40 characters', () => {
    const code = 'x'.repeat(40);
    expect(parseLine(`${code},5`).rows).toEqual([{ line: 2, code, priceCents: 500 }]);
  });

  it('refuses the second line of a code that appears twice', () => {
    const result = parseImportCsv('code,price\nA,1\nA,2\n');
    expect(result.rows).toEqual([{ line: 2, code: 'A', priceCents: 100 }]);
    expect(result.errors).toEqual([{ line: 3, reason: expect.any(String) }]);
  });

  it('reports every bad line, in line order, and keeps the good ones', () => {
    const result = parseImportCsv('code,price\nA,x\nB,1\n"C,2\nD,3\n');
    expect(result.rows).toEqual([
      { line: 3, code: 'B', priceCents: 100 },
      { line: 5, code: 'D', priceCents: 300 },
    ]);
    expect(result.errors.map((error) => error.line)).toEqual([2, 4]);
  });

  it('does not copy the code or the price of a bad line into the reason', () => {
    const result = parseImportCsv('code,price\nSECRET-CODE,oops\n');
    expect(JSON.stringify(result.errors)).not.toContain('SECRET-CODE');
    expect(JSON.stringify(result.errors)).not.toContain('oops');
  });
});
