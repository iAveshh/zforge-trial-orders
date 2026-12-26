/**
 * Splits an amount over open amounts in proportion, by largest remainder, ties to the earlier entry.
 * The caller gives the entries in ascending invoice id, with 0 < amountCents <= their sum.
 */
export function splitAmount(amountCents: number, openCents: number[]): number[] {
  const amount = BigInt(amountCents);
  const open = openCents.map((value) => BigInt(value));
  const sum = open.reduce((total, value) => total + value, BigInt(0));
  const shares = open.map((value) => (amount * value) / sum);
  const rest = open.map((value) => (amount * value) % sum);
  const left = Number(shares.reduce((remaining, share) => remaining - share, amount));
  const order = open
    .map((_, index) => index)
    .sort((a, b) => (rest[a] === rest[b] ? a - b : rest[a]! > rest[b]! ? -1 : 1));
  for (const index of order.slice(0, left)) shares[index] = shares[index]! + BigInt(1);
  return shares.map(Number);
}
