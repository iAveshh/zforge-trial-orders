import { describe, expect, it } from 'vitest';
import { readNoteChange } from '../src/orders/input.js';

describe('reading a new note', () => {
  it('trims the text and turns \r\n into \n', () => {
    expect(readNoteChange({ note: '  Side gate\r\nRing twice  ' })).toBe('Side gate\nRing twice');
  });

  it('takes an empty note, or one of spaces only, as no note', () => {
    expect(readNoteChange({ note: '' })).toBe('');
    expect(readNoteChange({ note: '   ' })).toBe('');
  });

  it('counts a \r\n as one character for the limit of 500', () => {
    const note = `${'a'.repeat(249)}\r\n${'b'.repeat(250)}`;
    expect(readNoteChange({ note })).toBe(`${'a'.repeat(249)}\n${'b'.repeat(250)}`);
    expect(() => readNoteChange({ note: `${'a'.repeat(250)}\r\n${'b'.repeat(250)}` })).toThrow('too long');
  });

  it('refuses a missing note, a note that is not text and a NUL character', () => {
    for (const fields of [{}, { note: null }, { note: 5 }, { note: ['x'] }]) {
      expect(() => readNoteChange(fields)).toThrow('Note must be text');
    }
    expect(() => readNoteChange({ note: 'a\u0000b' })).toThrow('not allowed');
  });
});
