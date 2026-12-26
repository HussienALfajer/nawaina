// The prices as they are being typed. What a ride costs is worked out by the server alone.
import type { TariffPeriod } from '@nawaina/api-client';
import { decimalOf } from './typed.ts';

export const VEHICLES = ['taxi', 'private'] as const;
export type Vehicle = (typeof VEHICLES)[number];
export const AMOUNTS = ['opening', 'kmInside', 'kmOutside', 'minute', 'minimum'] as const;
export type Amount = (typeof AMOUNTS)[number];

/** In pounds, as somebody types them. */
export type Typed = Record<Amount, string>;
export type DraftPeriod = Omit<TariffPeriod, 'rates'> & { rates: Record<Vehicle, Typed> };

export const DAY = 24 * 60;
/** The smallest banknote, in minor units (MON-3). */
const BANKNOTE = 1_000;

/** `45` and `4.5` become 4500 and 450 minor units. Nothing, when it is no amount yet. */
export function minorOf(typed: string): number | undefined {
  const [, pounds, part = ''] = /^(\d{1,6})(?:\.(\d{1,2})?)?$/.exec(typed) ?? [];
  return pounds === undefined ? undefined : Number(pounds) * 100 + Number(part.padEnd(2, '0'));
}
export const typedOf = (minor: number): string =>
  minor % 100 === 0
    ? String(minor / 100)
    : `${Math.floor(minor / 100)}.${String(minor % 100).padStart(2, '0')}`;
/** What of the pressed keys can be an amount. */
export const amountOnly = (typed: string): string => decimalOf(typed, 6);

const eachAmount = <Value>(make: (amount: Amount) => Value) =>
  Object.fromEntries(AMOUNTS.map((amount) => [amount, make(amount)])) as Record<Amount, Value>;
const NOT_TYPED: Typed = eachAmount(() => '');

/** Before the first tariff: the two periods of the spec, without a price. Nothing is invented. */
export const firstDraft = (day: string, night: string): DraftPeriod[] => [
  { name: day, date: null, fromMinute: 360, toMinute: 1320, rates: { taxi: NOT_TYPED, private: NOT_TYPED } },
  {
    name: night,
    date: null,
    fromMinute: 1320,
    toMinute: 360,
    rates: { taxi: NOT_TYPED, private: NOT_TYPED },
  },
];

export const draftOf = (periods: TariffPeriod[]): DraftPeriod[] =>
  periods.map(({ rates, ...period }) => ({
    ...period,
    rates: {
      taxi: eachAmount((amount) => typedOf(rates.taxi[amount])),
      private: eachAmount((amount) => typedOf(rates.private[amount])),
    },
  }));

export const isWhole = (typed: Typed): boolean =>
  AMOUNTS.every((amount) => minorOf(typed[amount]) !== undefined);
/** No customer could pay it with banknotes, so the server refuses it too. */
export const isPayable = ({ minimum }: Typed): boolean => {
  const minor = minorOf(minimum);
  return minor === undefined || (minor >= BANKNOTE && minor % BANKNOTE === 0);
};

/** For the server, or nothing while a price is missing. `instead` fills the gaps, only to look at. */
export function periodsOf(draft: DraftPeriod[], instead?: Typed): TariffPeriod[] | undefined {
  const minorRates = (typed: Typed) => {
    const whole = isWhole(typed) && isPayable(typed) ? typed : instead;
    return whole && isWhole(whole) && isPayable(whole)
      ? eachAmount((amount) => minorOf(whole[amount]) as number)
      : undefined;
  };
  const periods: TariffPeriod[] = [];
  for (const { rates, name, date, fromMinute, toMinute } of draft) {
    const [taxi, own] = [minorRates(rates.taxi), minorRates(rates.private)];
    if (!taxi || !own) return undefined;
    periods.push({ name, date, fromMinute, toMinute, rates: { taxi, private: own } });
  }
  return periods;
}

/** The minutes of a period, in two parts when it goes over midnight. */
const partsOf = ({ fromMinute: from, toMinute: to }: DraftPeriod): [number, number][] =>
  from < to
    ? [[from, to]]
    : [
        [from, DAY],
        [0, to],
      ];

const isSame = (one: DraftPeriod, other: DraftPeriod) =>
  one.name === other.name && JSON.stringify(one.rates) === JSON.stringify(other.rates);

/** The periods of every day from pieces of the day: neighbours with one name and price become one. */
function joined(pieces: { from: number; to: number; of: DraftPeriod }[]): DraftPeriod[] {
  const sorted = pieces.filter(({ from, to }) => from < to).sort((a, b) => a.from - b.from);
  const together: typeof pieces = [];
  for (const piece of sorted) {
    const last = together.at(-1);
    if (last && last.to === piece.from && isSame(last.of, piece.of)) last.to = piece.to;
    else together.push({ ...piece });
  }
  const [first, last] = [together[0], together.at(-1)];
  // Over midnight.
  if (first && last && first !== last && isSame(first.of, last.of)) {
    last.to = first.to;
    together.shift();
  }
  return together.map(({ from, to, of }) => ({ ...of, fromMinute: from, toMinute: to }));
}
const piecesOf = (draft: DraftPeriod[]) =>
  draft
    .filter(({ date }) => date === null)
    .flatMap((of) => partsOf(of).map(([from, to]) => ({ from, to, of })));

export const overlapsOnItsDate = (draft: DraftPeriod[], added: DraftPeriod): boolean =>
  added.date !== null &&
  draft.some(
    ({ date, fromMinute, toMinute }) =>
      date === added.date && fromMinute < added.toMinute && added.fromMinute < toMinute,
  );

const inOrder = (daily: DraftPeriod[], draft: DraftPeriod[]) => [
  ...daily.sort((a, b) => a.fromMinute - b.fromMinute),
  ...draft
    .filter(({ date }) => date !== null)
    .sort((a, b) => `${a.date}`.localeCompare(`${b.date}`) || a.fromMinute - b.fromMinute),
];

/**
 * With one more period. One of every day takes its hours from the others, so that each minute still
 * has exactly one price (AC-13).
 */
export function withPeriod(draft: DraftPeriod[], added: DraftPeriod): DraftPeriod[] {
  if (added.date !== null) return inOrder(daily(draft), [...draft, added]);
  const cuts = partsOf(added);
  const left = cuts.reduce(
    (pieces, [from, to]) =>
      pieces.flatMap((piece) => [
        { ...piece, to: Math.min(piece.to, from) },
        { ...piece, from: Math.max(piece.from, to) },
      ]),
    piecesOf(draft),
  );
  const own = cuts.map(([from, to]) => ({ from, to, of: added }));
  return inOrder(joined([...left, ...own]), draft);
}

const daily = (draft: DraftPeriod[]) => draft.filter(({ date }) => date === null);

/** Without one. Of the periods of every day the one before it takes its hours. */
export function withoutPeriod(draft: DraftPeriod[], gone: DraftPeriod): DraftPeriod[] {
  const rest = draft.filter((period) => period !== gone);
  if (gone.date !== null) return rest;
  const heir =
    daily(rest).find(({ toMinute }) => toMinute % DAY === gone.fromMinute % DAY) ?? daily(rest).at(-1);
  if (!heir) return draft;
  return inOrder(
    joined([...piecesOf(rest), ...partsOf(gone).map(([from, to]) => ({ from, to, of: heir }))]),
    rest,
  );
}

export const clockOf = (minute: number): string =>
  `${String(Math.floor(minute / 60)).padStart(2, '0')}:${String(minute % 60).padStart(2, '0')}`;
export const minuteOf = (clock: string): number => {
  const [hours = 0, minutes = 0] = clock.split(':').map(Number);
  return hours * 60 + minutes;
};
