import { invalid } from '../http/errors.js';
import { MAX_ID, readWhole, type Fields } from '../http/input.js';

export type ReturnState = 'unopened' | 'damaged';

export interface ReturnLineInput {
  lineId: number;
  quantity: number;
}

export interface ReturnInput {
  condition: ReturnState;
  lines: ReturnLineInput[];
}

function isObject(value: unknown): value is Fields {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/**
 * The body of a return request. Only the shape is checked here: a zero or negative quantity or
 * lineId passes, so that the return rules refuse it with 409 rather than this check with 400.
 */
export function readReturn(fields: Fields): ReturnInput {
  if (!isObject(fields)) throw invalid('The body must be a JSON object');
  const { condition, lines } = fields;
  if (condition !== 'unopened' && condition !== 'damaged') {
    throw invalid('Condition must be unopened or damaged');
  }
  if (!Array.isArray(lines)) throw invalid('Lines must be a list');
  return {
    condition,
    lines: lines.map((line) => {
      if (!isObject(line)) throw invalid('Each line must be an object');
      return {
        lineId: readWhole(line, 'lineId', 'Line', { max: MAX_ID }),
        quantity: readWhole(line, 'quantity', 'Quantity', { max: MAX_ID }),
      };
    }),
  };
}
