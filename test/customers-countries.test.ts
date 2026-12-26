import { describe, expect, it } from 'vitest';
import { countByCountry } from '../src/customers/countries.js';

/** Customers with ids 1, 2, 3, ... in the order of the countries given. */
const added = (...countries: string[]) => countries.map((country, index) => ({ id: index + 1, country }));

describe('countByCountry', () => {
  it('gives nothing for no customers', () => {
    expect(countByCountry([])).toEqual([]);
  });

  it('counts each country once, the largest number first', () => {
    expect(countByCountry(added('Spain', 'Italy', 'Italy'))).toEqual([
      { country: 'Italy', customers: 2 },
      { country: 'Spain', customers: 1 },
    ]);
  });

  it('lists equal numbers by name, A to Z, ignoring case', () => {
    const counts = countByCountry(added('Zambia', 'chile', 'Österreich', 'Belgium'));
    expect(counts.map((count) => count.country)).toEqual(['Belgium', 'chile', 'Österreich', 'Zambia']);
  });

  it('counts texts that differ in case or surrounding spaces as one, spelled as the lowest id has it', () => {
    const customers = [
      { id: 7, country: 'FRANCE' },
      { id: 3, country: '  France ' },
      { id: 9, country: 'france' },
    ];
    expect(countByCountry(customers)).toEqual([{ country: 'France', customers: 3 }]);
  });
});
