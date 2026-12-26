const HEADER = 'name,email,addressLine1,addressLine2,city,postcode,country';

/** A file that cannot be imported at all. The message never repeats text of the file. */
export class ImportFileError extends Error {}

export interface CsvRow {
  /** The physical line on which the row starts; the header is line 1. */
  line: number;
  fields: string[];
}

function rowsOf(text: string): CsvRow[] {
  const rows: CsvRow[] = [];
  let index = 0;
  let line = 2;
  const lineEnd = () => (text[index] === '\n' ? 1 : text.startsWith('\r\n', index) ? 2 : 0);
  while (index < text.length) {
    const empty = lineEnd();
    if (empty) {
      index += empty;
      line += 1;
      continue;
    }
    const start = line;
    const fields: string[] = [];
    for (;;) {
      let value = '';
      if (text[index] === '"') {
        index += 1;
        for (;;) {
          const character = text[index];
          if (character === undefined) throw new ImportFileError(`Line ${start}: a quoted field is not closed`);
          if (character === '"') {
            if (text[index + 1] !== '"') break;
            index += 1;
          }
          if (character === '\n') line += 1;
          value += character;
          index += 1;
        }
        index += 1;
        if (index < text.length && text[index] !== ',' && !lineEnd()) {
          throw new ImportFileError(`Line ${start}: a quoted field is followed by other text`);
        }
      } else {
        while (index < text.length && text[index] !== ',' && !lineEnd()) value += text[index++];
      }
      fields.push(value);
      if (text[index] !== ',') break;
      index += 1;
    }
    index += lineEnd();
    line += 1;
    rows.push({ line: start, fields });
  }
  return rows;
}

/** The rows below the header of a UTF-8 customer list. */
export function readCustomerCsv(bytes: Uint8Array): CsvRow[] {
  let text: string;
  try {
    // The decoder drops a byte order mark.
    text = new TextDecoder('utf-8', { fatal: true }).decode(bytes);
  } catch {
    throw new ImportFileError('The file is not UTF-8');
  }
  const end = text.indexOf('\n');
  const header = (end === -1 ? text : text.slice(0, end)).replace(/\r$/, '');
  if (header !== HEADER) throw new ImportFileError(`The first line must be ${HEADER}`);
  return end === -1 ? [] : rowsOf(text.slice(end + 1));
}
