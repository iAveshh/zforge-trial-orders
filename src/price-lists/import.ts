export interface ImportRow {
  line: number;
  code: string;
  priceCents: number;
}

export interface ImportError {
  line: number;
  reason: string;
}

export interface ParsedImport {
  rows: ImportRow[];
  errors: ImportError[];
}

const HEADER = 'code,price';
const MAX_CODE_LENGTH = 40;
const MAX_PRICE_CENTS = 10_000_000;

type LineResult = { code: string; priceCents: number } | { reason: string };

/** Reads one data line: a code (quoted or not), a comma, and a price with no spaces around it. */
function parseLine(content: string): LineResult {
  if (content.trim() === '') return { reason: 'empty line' };

  let code: string;
  let rest: string;
  if (content.startsWith('"')) {
    let value = '';
    let index = 1;
    let closed = false;
    while (index < content.length) {
      const character = content[index]!;
      if (character === '"') {
        if (content[index + 1] === '"') {
          value += '"';
          index += 2;
          continue;
        }
        closed = true;
        index += 1;
        break;
      }
      value += character;
      index += 1;
    }
    if (!closed) return { reason: 'unclosed quote' };
    if (content[index] !== ',') return { reason: 'quote not followed by a comma' };
    code = value;
    rest = content.slice(index + 1);
  } else {
    const comma = content.indexOf(',');
    if (comma === -1) return { reason: 'wrong field count' };
    code = content.slice(0, comma);
    if (code.includes('"')) return { reason: 'quote inside an unquoted code' };
    rest = content.slice(comma + 1);
  }

  if (rest.includes(',')) return { reason: 'wrong field count' };
  if (rest.includes('"')) return { reason: 'quote in the price' };

  const key = code.trim();
  if (key === '') return { reason: 'the code is empty' };
  if (key.includes('\u0000')) return { reason: 'a character that is not allowed' };
  if (key.length > MAX_CODE_LENGTH) return { reason: `code longer than ${MAX_CODE_LENGTH} characters` };

  const match = /^(\d+)(?:\.(\d{1,2}))?$/.exec(rest);
  if (!match) return { reason: 'wrong price' };
  const priceCents = Number(match[1]) * 100 + Number((match[2] ?? '').padEnd(2, '0'));
  if (priceCents > MAX_PRICE_CENTS) return { reason: 'price above 100000.00' };
  return { code: key, priceCents };
}

/**
 * Parses the text of an import file. Every bad line is reported with its line number;
 * the first line must be the header. Line numbers count from the header as line 1.
 * No code or price of the file is copied into a reason.
 */
export function parseImportCsv(text: string): ParsedImport {
  const body = text.startsWith('\uFEFF') ? text.slice(1) : text;
  const lines = body.split('\n');
  if (lines.length > 1 && lines[lines.length - 1] === '') lines.pop();

  const rows: ImportRow[] = [];
  const errors: ImportError[] = [];
  const seen = new Set<string>();
  lines.forEach((raw, index) => {
    const line = index + 1;
    const content = raw.endsWith('\r') ? raw.slice(0, -1) : raw;
    if (line === 1) {
      if (content.trim() !== HEADER) errors.push({ line, reason: 'the first line must be code,price' });
      return;
    }
    const parsed = parseLine(content);
    if ('reason' in parsed) {
      errors.push({ line, reason: parsed.reason });
      return;
    }
    if (seen.has(parsed.code)) {
      errors.push({ line, reason: 'code repeated in the file' });
      return;
    }
    seen.add(parsed.code);
    rows.push({ line, code: parsed.code, priceCents: parsed.priceCents });
  });
  return { rows, errors };
}
