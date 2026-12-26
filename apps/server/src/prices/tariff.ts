// What a tariff may be and what changes between two of them. No database, no clock.
import { BANKNOTE, fare, type Rates, type Way } from './fare.ts';
import { VEHICLE_TYPES, type VehicleType } from './price.ts';

export type Period = {
  name: string;
  /** `2027-03-20` for one day only, null for every day. */
  date: string | null;
  /** Minutes since midnight in Syria. Every day, 1320 to 360 goes over midnight. */
  fromMinute: number;
  toMinute: number;
  rates: Record<VehicleType, Rates>;
};

const DAY = 1_440;
/** The same limit as in the database. It only keeps a typing error out. */
const MOST = 100_000_000;
const AMOUNTS = ['opening', 'kmInside', 'kmOutside', 'minute', 'minimum'] as const;
export type Amount = (typeof AMOUNTS)[number];

export type TariffProblem = 'gap' | 'overlap' | 'amount' | 'minimum';

/** Two parts for a period that goes over midnight. */
const partsOf = ({ fromMinute: from, toMinute: to }: Period): [number, number][] =>
  from < to
    ? [[from, to]]
    : [
        [from, DAY],
        [0, to],
      ];

/** Whether these parts lie side by side: how many minutes they cover, and whether two of them meet. */
function covered(periods: Period[]): { minutes: number; overlap: boolean } {
  const parts = periods.flatMap(partsOf).sort(([a], [b]) => a - b);
  return {
    minutes: parts.reduce((sum, [from, to]) => sum + to - from, 0),
    overlap: parts.some(([from], index) => index > 0 && from < (parts[index - 1]?.[1] ?? 0)),
  };
}

const datesOf = (periods: Period[]) => [...new Set(periods.flatMap(({ date }) => date ?? []))];

/** AC-13: what is wrong, or nothing. The database checks the same once more, and decides. */
export function problemOf(periods: Period[]): TariffProblem | null {
  for (const { rates } of periods) {
    for (const type of VEHICLE_TYPES) {
      if (AMOUNTS.some((amount) => rates[type][amount] < 0 || rates[type][amount] > MOST)) return 'amount';
      if (rates[type].minimum < BANKNOTE || rates[type].minimum % BANKNOTE !== 0) return 'minimum';
    }
  }
  const daily = covered(periods.filter(({ date }) => date === null));
  if (daily.overlap) return 'overlap';
  for (const day of datesOf(periods)) {
    const own = periods.filter(({ date }) => date === day);
    if (own.some(({ fromMinute, toMinute }) => fromMinute >= toMinute) || covered(own).overlap)
      return 'overlap';
  }
  return daily.minutes === DAY ? null : 'gap';
}

/** The period of this minute. On a date with a period of its own, that one. */
function periodAt(periods: Period[], date: string | null, minute: number): Period | undefined {
  const counts = (period: Period) => partsOf(period).some(([from, to]) => minute >= from && minute < to);
  return (
    (date !== null && periods.find((period) => period.date === date && counts(period))) ||
    periods.find((period) => period.date === null && counts(period))
  );
}

/**
 * INV-8: whether any amount is higher than before at any minute, on an ordinary day or on a date that
 * one of both names. `today` in Syria: what a date in the past had does not matter any more.
 */
export function rises(before: Period[], after: Period[], today: string): boolean {
  const all = [...before, ...after];
  const minutes = [
    ...new Set([0, ...all.flatMap(({ fromMinute, toMinute }) => [fromMinute, toMinute % DAY])]),
  ];
  const days = [null, ...datesOf(all).filter((date) => date >= today)];
  return days.some((date) =>
    minutes.some((minute) => {
      const [old, now] = [periodAt(before, date, minute), periodAt(after, date, minute)];
      if (!old || !now) return false;
      return VEHICLE_TYPES.some((type) =>
        AMOUNTS.some((amount) => now.rates[type][amount] > old.rates[type][amount]),
      );
    }),
  );
}

/** The three rides of the approved drawing. */
const RIDES = {
  inside: { metresInside: 3_000, metresOutside: 0, seconds: 480 },
  village: { metresInside: 3_000, metresOutside: 9_000, seconds: 1_080 },
  short: { metresInside: 1_000, metresOutside: 0, seconds: 180 },
} as const satisfies Record<string, Way>;
export type ExampleRide = keyof typeof RIDES;

/** Every price that counts today at some minute of this new period. */
function replacedBy(period: Period, before: Period[]): Period[] {
  const parts = partsOf(period);
  const minutes = [...parts.map(([from]) => from), ...before.flatMap(partsOf).map(([from]) => from)];
  const found = minutes
    .filter((minute) => parts.some(([from, to]) => minute >= from && minute < to))
    .map((minute) => periodAt(before, period.date, minute));
  return [...new Set(found)].filter((one) => one !== undefined);
}

/** AC-15: what the owner sees before approving. */
export function compare(before: Period[] | undefined, after: Period[], warningPercent: number) {
  const each = after.flatMap((period, index) =>
    VEHICLE_TYPES.map((vehicleType) => ({
      about: { period: index, vehicleType },
      now: period.rates[vehicleType],
      olds: replacedBy(period, before ?? []).map(({ rates }) => rates[vehicleType]),
    })),
  );
  // A new period may lie over several of before. The one that changes most is the one to look at.
  const farthest = (now: number, olds: number[]): number | undefined =>
    olds.toSorted((a, b) => Math.abs(now - b) - Math.abs(now - a))[0];
  return {
    rides: each.flatMap(({ about, now, olds }) =>
      (Object.keys(RIDES) as ExampleRide[]).map((ride) => {
        const price = fare(now, RIDES[ride]);
        const old = farthest(
          price,
          olds.map((one) => fare(one, RIDES[ride])),
        );
        return { ...about, ride, old: old ?? null, new: price };
      }),
    ),
    largeChanges: each.flatMap(({ about, now, olds }) =>
      AMOUNTS.flatMap((amount) => {
        const large = olds
          .map((one) => one[amount])
          .filter((old) => Math.abs(now[amount] - old) * 100 > old * warningPercent);
        const old = farthest(now[amount], large);
        return old === undefined ? [] : [{ ...about, amount, old, new: now[amount] }];
      }),
    ),
    cheaperOutside: each.flatMap(({ about, now }) => (now.kmOutside < now.kmInside ? [about] : [])),
  };
}
