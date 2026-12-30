import { textOf } from './Text.tsx';

const clock = new Intl.DateTimeFormat('en-GB', {
  timeZone: 'Asia/Damascus',
  hour: '2-digit',
  minute: '2-digit',
  hourCycle: 'h23',
});

/** The hour in Syria, whatever the clock of this computer is set to (ADR-0005 point 6). */
export const syrianTime = (moment: Date): string => clock.format(moment);

const day = new Intl.DateTimeFormat('en-GB', {
  timeZone: 'Asia/Damascus',
  day: '2-digit',
  month: '2-digit',
  year: 'numeric',
});

/** The day in Syria: `24/12/2026`. */
export const syrianDay = (moment: Date): string => day.format(moment);

const sortable = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Damascus' });
/** The day in Syria as a key: `2026-12-24`. */
export const syrianDate = (moment: Date): string => sortable.format(moment);

const words = new Intl.DateTimeFormat('ar-SY-u-nu-latn', {
  // Noon of that day in Greenwich, so that no time zone moves it.
  timeZone: 'UTC',
  weekday: 'long',
  day: 'numeric',
  month: 'long',
});
const DAY_MS = 24 * 60 * 60_000;

/** «اليوم», «أمس» or «الأحد 27 كانون الأول», for a day such as `2026-12-27`. */
export function dayInWords(date: string, now: Date): string {
  const noon = new Date(`${date}T12:00:00Z`);
  const ago = Math.round((Date.parse(`${syrianDate(now)}T12:00:00Z`) - noon.getTime()) / DAY_MS);
  if (ago === 0) return textOf('today');
  if (ago === 1) return textOf('yesterday');
  const parts = words.formatToParts(noon);
  return ['weekday', 'day', 'month'].map((name) => parts.find(({ type }) => type === name)?.value).join(' ');
}

/** «31 آذار», for a day such as `2027-03-31`, and with its year when that is wanted. */
export function dayAndMonth(date: string, { withYear = false } = {}): string {
  const parts = words.formatToParts(new Date(`${date}T12:00:00Z`));
  const said = ['day', 'month'].map((name) => parts.find(({ type }) => type === name)?.value);
  return [...said, ...(withYear ? [date.slice(0, 4)] : [])].join(' ');
}

/** 3 January 2027 was a Sunday, which is 0. */
const dayNames = new Intl.DateTimeFormat('ar-SY', { weekday: 'long', timeZone: 'UTC' });
export const weekday = (day: number): string => dayNames.format(new Date(Date.UTC(2027, 0, 3 + day)));

const hour = (of: number) => (of === 24 ? textOf('midnight') : `${of}:00`);
type Hours = { opensAt: number; closesAt: number; closedDay: number | null };
/** «9:00 إلى 21:00 كل يوم», or with the day on which it is closed. */
export function openingHours({ opensAt, closesAt, closedDay }: Hours): string {
  const times = { from: hour(opensAt), to: hour(closesAt) };
  return closedDay === null
    ? textOf('openEveryDay', times)
    : textOf('openExceptOn', { ...times, day: weekday(closedDay) });
}
