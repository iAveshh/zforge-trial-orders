export const STATUSES = ['draft', 'placed', 'shipped', 'cancelled'] as const;
export type Status = (typeof STATUSES)[number];

const MOVES: Record<Status, Status[]> = {
  draft: ['placed', 'cancelled'],
  placed: ['shipped', 'cancelled'],
  shipped: [],
  cancelled: [],
};

export function canMove(from: Status, to: Status): boolean {
  return MOVES[from].includes(to);
}
