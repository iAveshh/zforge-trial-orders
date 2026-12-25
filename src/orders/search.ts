/** The customer search text from the query string: the first value only, trimmed; empty when there is none. */
export function parseCustomerSearch(query: URLSearchParams): string {
  return (query.getAll('customer')[0] ?? '').trim();
}

/** The text with the LIKE wildcards and the escape character itself made literal. */
export function escapeLike(text: string): string {
  return text.replace(/[\\%_]/g, (character) => `\\${character}`);
}
