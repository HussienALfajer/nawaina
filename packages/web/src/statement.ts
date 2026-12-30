import { syrianDate } from './syrian-time.ts';

type Line = {
  id: string;
  at: string;
  isTakenBack?: boolean;
  /** What is taken back by this line. */
  takesBack?: string | null;
  handoverId?: string | null;
  ride?: { id: string } | null;
};
type Statement = { lines: Line[]; days?: { day: string }[]; next: string | null };

const added = <Item>(first: Item[], more: Item[] | undefined, key: (item: Item) => string): Item[] => {
  const known = new Set(first.map(key));
  return [...first, ...(more?.filter((item) => !known.has(key(item))) ?? [])];
};
const aboutOf = ({ handoverId, ride }: Line) => handoverId ?? ride?.id;
/** A line that was read earlier does not know yet that a newer one takes it back. */
function markTakenBack<Of extends Line>(lines: Of[]): Of[] {
  const gone = new Set(lines.filter(({ takesBack }) => takesBack).map(aboutOf));
  return lines.map((line) =>
    line.takesBack || line.isTakenBack || !gone.has(aboutOf(line)) || !aboutOf(line)
      ? line
      : { ...line, isTakenBack: true },
  );
}
/** A day that the newer page reaches and does not name has nothing left: everything in it was taken back. */
const stillThere = (newer: Statement, older: Statement) => {
  const last = newer.lines.at(-1);
  const from = last && syrianDate(new Date(last.at));
  return older.days?.filter(({ day }) => !from || day < from);
};
const together = <Of extends Statement>(newer: Of, older: Of): Of => ({
  ...newer,
  lines: markTakenBack(added(newer.lines, older.lines, ({ id }) => id)),
  ...(newer.days && { days: added(newer.days, stillThere(newer, older), ({ day }) => day) }),
  next: older.next,
});

/**
 * The newest page of an account, before what was read earlier. Lines are never changed or taken away, so
 * those are still right, and only learn that a newer one takes them back. Only when so much is new that both do not touch, it begins anew.
 */
export function withNewest<Of extends Statement>(newest: Of, read: Of | undefined): Of {
  const known = new Set(read?.lines.map(({ id }) => id));
  return read && newest.lines.some(({ id }) => known.has(id)) ? together(newest, read) : newest;
}
/** The next page, after what was read before. */
export const withOlder = <Of extends Statement>(read: Of, older: Of): Of => together(read, older);
