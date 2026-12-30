const withFraction = new Intl.NumberFormat('en-US', { minimumFractionDigits: 2 });
const whole = new Intl.NumberFormat('en-US');

/** An amount of minor units as digits: `44.50`, `1,850` (MON-6). The separators are proposed, not decided. */
export const digits = (minor: number): string =>
  // A whole number of minor units below 2^53 keeps its two places in this division.
  (minor % 100 === 0 ? whole : withFraction).format(minor / 100);

export const CURRENCY = 'ل.س';

/** With its currency, which stays on the same line. */
export const amount = (minor: number): string => `${digits(minor)}\u00a0${CURRENCY}`;

/** By how much a balance grew or fell: `+500`, `−400`. */
export const signed = (minor: number): string => `${minor < 0 ? '−' : '+'}${digits(Math.abs(minor))}`;
