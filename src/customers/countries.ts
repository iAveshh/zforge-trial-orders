export interface CountryCount {
  country: string;
  customers: number;
}

/**
 * The number of customers of each country, the largest first, equal numbers by name. Country texts that differ only in
 * case or surrounding spaces are one country, spelled as its customer with the lowest id has it.
 */
export function countByCountry(customers: readonly { id: number; country: string }[]): CountryCount[] {
  const groups = new Map<string, CountryCount & { firstId: number }>();
  for (const { id, country } of customers) {
    const name = country.trim();
    const key = name.toLowerCase();
    const group = groups.get(key);
    if (!group) {
      groups.set(key, { country: name, customers: 1, firstId: id });
      continue;
    }
    group.customers += 1;
    if (id < group.firstId) {
      group.firstId = id;
      group.country = name;
    }
  }
  return [...groups]
    .sort(([keyA, a], [keyB, b]) => b.customers - a.customers || keyA.localeCompare(keyB, 'en'))
    .map(([, { country, customers }]) => ({ country, customers }));
}
