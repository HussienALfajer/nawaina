type Statement = { lines: { id: string }[]; days?: { day: string }[]; next: string | null };

const added = <Item>(first: Item[], more: Item[] | undefined, key: (item: Item) => string): Item[] => {
  const known = new Set(first.map(key));
  return [...first, ...(more?.filter((item) => !known.has(key(item))) ?? [])];
};
const together = <Of extends Statement>(newer: Of, older: Of): Of => ({
  ...newer,
  lines: added(newer.lines, older.lines, ({ id }) => id),
  ...(newer.days && { days: added(newer.days, older.days, ({ day }) => day) }),
  next: older.next,
});

/**
 * The newest page of an account, before what was read earlier. Lines are never changed or taken away, so
 * those are still right. Only when so much is new that both do not touch, it begins anew.
 */
export function withNewest<Of extends Statement>(newest: Of, read: Of | undefined): Of {
  const known = new Set(read?.lines.map(({ id }) => id));
  return read && newest.lines.some(({ id }) => known.has(id)) ? together(newest, read) : newest;
}
/** The next page, after what was read before. */
export const withOlder = <Of extends Statement>(read: Of, older: Of): Of => together(read, older);
