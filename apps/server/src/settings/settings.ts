import { type Kysely, sql } from 'kysely';
import { asProblem } from '../database/refusal.ts';
import type { DB } from '../database/schema.generated.ts';
import { clockOf } from '../prices/versions.ts';

/** Every number the owner may change, by its name. The starting value is in the migration that adds it. */
export type Numbers = {
  /** Minor units one person may post by hand on one account in one Syrian day (MON-15). */
  manualEntryLimit: number;
  /** How long a seat stays held while the customer completes the booking. **P** in coach.md: proposed, not decided. */
  seatHoldMinutes: number;
  /** After this many wrong tries an e-mail has to wait (D-049). */
  staffTries: number;
  /** How long it waits. */
  staffWaitMinutes: number;
  /** After this long without use a session of the panel ends. */
  staffIdleHours: number;
  /** How many captains see one order at the same time (RIDE-10). */
  captainsPerRound: number;
  /** How long they have to answer before the search grows. */
  offerSeconds: number;
  /** After this long without an answer the search ends. */
  searchSeconds: number;
  /** The longest way by road from a captain to the customer. */
  pickupMaxMetres: number;
  /** The three above between Azaz and Aleppo, where few cars stand and nobody decides in 15 seconds (D-096). */
  aleppoPickupMaxMetres: number;
  aleppoOfferSeconds: number;
  aleppoSearchSeconds: number;
  /** Of the rest of the price, for who gets out on the road (D-098). */
  aleppoStopRestPercent: number;
  /** How often a customer may ask whether a captain is near, so that nobody finds the captains by asking. */
  nearbyQuestionsPerMinute: number;
  nearbyQuestionsPerDay: number;
  /** How long a captain waits before "did not come" is possible. */
  noShowMinutes: number;
  /** How often a captain may enter a wrong start code. */
  startCodeTries: number;
  /** How long a code for a phone works (D-050). */
  signInCodeMinutes: number;
  /** After this many wrong tries it is dead. */
  signInCodeTries: number;
  /** Messages with a code to one number in a Syrian day, both apps together, because each costs money. */
  messagesPerNumberPerDay: number;
  /** From this change of an amount on, the page asks whether it is meant. */
  priceWarningPercent: number;
  /** How far a point may lie from the nearest road (AC-8 of S-010). */
  roadWithinMetres: number;
  /** Shared by everybody behind one address. **P** in the spec of M1.1, like the next two. */
  codesPerAddressPerHour: number;
  /** For every country but Syria, by its country code. */
  messagesPerCountryPerDay: number;
  messagesToSyriaPerDay: number;
  /** A captain whose position is older is not asked, and hears of no new destination. */
  positionFreshSeconds: number;
  /** For an acceptance that is on its way when the ring is empty. */
  offerGraceSeconds: number;
  /** With less left of the search no offer goes out. */
  shortestOfferSeconds: number;
  /** After this many offers in a row without an answer the app asks «هل ما زلت هنا؟». */
  missedOffersBeforeAsking: number;
  /** How long that question waits before the work ends. */
  stillHereMinutes: number;
  /** How close to the place «وصلت» and the end are possible (150 m). */
  nearMetres: number;
  /** How long a price holds for the customer who saw it. */
  quoteMinutes: number;
  /** The same for a new destination during a ride: the car drives on while the customer thinks. */
  destinationQuoteSeconds: number;
  /** How long the app sends an order again by itself. */
  resendOrderMinutes: number;
  /** A criminal record is accepted this long after it was issued (CAP-1). */
  criminalRecordMonths: number;
  /** After this many days the papers of a rejected application are erased (D-065). */
  rejectedKeptDays: number;
  /** The same for one that was begun on a phone and never sent. */
  draftKeptDays: number;
  /** The same for one that was sent and in which nothing happened. */
  sentKeptDays: number;
  /** After this long without an answer an appeal belongs to the owner alone (CAP-20, CAP-24). */
  appealHours: number;
  /** What an agent keeps of each top-up, in tenths of a percent (MON-17). */
  agentShare: number;
  /** The most that one top-up may be, in minor units. */
  topUpMax: number;
  /** How long the other side may confirm cash (MON-18). */
  handoverMinutes: number;
  /** After this many days with our money an agent is late (D-032). */
  settlementDays: number;
  /** How many numbers an agent may look at in a Syrian day. */
  agentLookupsPerDay: number;
  /** After this many top-ups that one captain did not confirm, the agent waits an hour. **P**: proposed, not decided. */
  unconfirmedTopUpsPerHour: number;
  /** With a balance for so many rides or fewer the captain is warned (CAP-16). */
  balanceWarningRides: number;
  /** So long after the end of a ride its captain may say that the customer paid less (F012). */
  nonPaymentHours: number;
  /** So long an alarm rings at the people on duty alone (D-076). */
  alarmEscalateSeconds: number;
  /** So long after its end a shared ride can still be opened (D-078). */
  shareAfterArrivalMinutes: number;
  /** How long closed alarms are kept. **P** until L-09, like the next one. */
  alarmDays: number;
  /** How long the driven route of a ride is kept. */
  trackDays: number;
  /** How long the chat of a ride is kept after its end (D-077). */
  chatDays: number;
  /** The same for each message between a person and the team. **P** until L-09. */
  teamChatDays: number;
  /** How long after a ride both sides may rate it. */
  ratingDays: number;
  /** How many of the last ratings an average covers. */
  ratingsForAverage: number;
  /** With fewer ratings everybody reads «جديد». */
  ratingsShownFrom: number;
  /** Fewer new ones change no average, because one of them could be told from the jump. */
  ratingsPerChange: number;
  /** How long after a ride somebody may complain about it or ask for a forgotten thing. */
  complaintDays: number;
  /** Until then we answer a complaint. */
  complaintAnswerHours: number;
  /** So long the other side has, once it is asked. */
  otherSideHours: number;
  /** After so long without an answer about a forgotten thing the team calls the captain. */
  lostItemMinutes: number;
  /** How long the chat of a ride is kept after the end of a complaint about it (D-077). */
  chatDaysAfterComplaint: number;
  /** So long the number of a suspended person who left stays suspended (D-079). */
  suspendedNumberDays: number;
  /** Signals (F081). So many drives to the destination after a cancellation at the door, in so many days, each so long. */
  signalDrives: number;
  signalDriveDays: number;
  signalDriveMetres: number;
  /** So many rides of the same two people in so many days. */
  signalPairRides: number;
  signalPairDays: number;
  /** So many accounts on one phone in so many days. */
  signalAccounts: number;
  signalAccountDays: number;
  /** So many jumps within an hour, each faster than this. */
  signalJumps: number;
  signalJumpKmh: number;
  /** So many cancellations after the acceptance in so many days. */
  signalCancels: number;
  signalCancelDays: number;
  /** An average below this, in tenths of a star, with so many ratings or more. */
  signalAverageTenths: number;
  signalRatings: number;
  /** So long a call rings before nobody has answered (S-025). */
  callRingSeconds: number;
  /** So long a call waits for a network that is gone. */
  callReconnectSeconds: number;
  /** Cancelling is free for so long after the acceptance (RIDE-30). */
  freeCancelMinutes: number;
  /** And when the captain is later than promised by more than this. */
  captainLateMinutes: number;
  /** And when the car came no nearer than this since the acceptance (D-096). */
  carNearerMetres: number;
  /** With so many unpaid penalties nobody orders before they have talked to the team (D-093). */
  penaltiesBeforeTalk: number;
  /** Each full minute of waiting after the free ones, in minor units (RIDE-22). */
  waitingMinutePrice: number;
  /** No more minutes than these are paid. */
  waitingMostMinutes: number;
};
/** What is no number. Without a value it is null. */
export type Settings = Numbers & {
  supportPhone: string | null;
  /** What the emergency button calls. Without it nobody sees the button (D-052). */
  policePhone: string | null;
  /** One sentence for everybody who opens the app, until this moment. */
  announcement: { text: string; until: string } | null;
  /** Why no new order is taken at the moment. */
  ordersPaused: { reason: PauseReason } | null;
  /** Where applicants come to be seen. Without it no interview is arranged. */
  officeAddress: string | null;
  /** When somebody is there, as the applicant reads it. */
  officeHours: string | null;
  /** Whether somebody new may apply to become a captain on their phone. */
  joiningOpen: boolean;
  /** Whether agents may top captains up. Only the owner switches it, in the panel (L-04). */
  topUpsOpen: boolean;
  /** Whether customer and captain can call each other inside the app. Closed for real people until L-10. */
  callsOpen: boolean;
  /** So many days before the end of a paper the app warns: three numbers, each smaller than the last (CAP-6). */
  documentWarningDays: [number, number, number];
};
export const PAUSE_REASONS = ['repair', 'roads_unsafe', 'storm'] as const;
export type PauseReason = (typeof PAUSE_REASONS)[number];

/**
 * What each may be, both ends included. The constraints of the database say the same and decide; this is
 * for the message. The ranges are proposed, not decided.
 */
export const RANGES: Record<keyof Numbers, readonly [number, number]> = {
  manualEntryLimit: [0, 999_999_999_999_999],
  seatHoldMinutes: [1, 9_999],
  staffTries: [3, 10],
  staffWaitMinutes: [5, 1_440],
  staffIdleHours: [1, 72],
  captainsPerRound: [1, 9],
  offerSeconds: [5, 60],
  searchSeconds: [60, 600],
  pickupMaxMetres: [500, 20_000],
  aleppoPickupMaxMetres: [500, 20_000],
  aleppoOfferSeconds: [15, 120],
  aleppoSearchSeconds: [60, 900],
  aleppoStopRestPercent: [0, 100],
  nearbyQuestionsPerMinute: [1, 60],
  nearbyQuestionsPerDay: [6, 1000],
  noShowMinutes: [1, 30],
  startCodeTries: [3, 10],
  signInCodeMinutes: [2, 15],
  signInCodeTries: [3, 10],
  messagesPerNumberPerDay: [2, 20],
  priceWarningPercent: [5, 100],
  roadWithinMetres: [50, 1_000],
  codesPerAddressPerHour: [1, 1_000],
  messagesPerCountryPerDay: [0, 100_000],
  messagesToSyriaPerDay: [0, 100_000],
  positionFreshSeconds: [10, 300],
  offerGraceSeconds: [0, 10],
  shortestOfferSeconds: [1, 30],
  missedOffersBeforeAsking: [1, 20],
  stillHereMinutes: [1, 30],
  nearMetres: [30, 1_000],
  quoteMinutes: [1, 30],
  destinationQuoteSeconds: [20, 300],
  resendOrderMinutes: [1, 15],
  criminalRecordMonths: [1, 12],
  rejectedKeptDays: [1, 90],
  draftKeptDays: [1, 90],
  sentKeptDays: [30, 365],
  appealHours: [1, 48],
  agentShare: [0, 100],
  topUpMax: [10_00, 100_000_00],
  handoverMinutes: [5, 60],
  settlementDays: [1, 60],
  agentLookupsPerDay: [10, 1_000],
  unconfirmedTopUpsPerHour: [3, 100],
  balanceWarningRides: [1, 20],
  nonPaymentHours: [1, 168],
  alarmEscalateSeconds: [15, 300],
  shareAfterArrivalMinutes: [0, 1_440],
  alarmDays: [30, 1_095],
  trackDays: [30, 1_095],
  chatDays: [1, 365],
  teamChatDays: [30, 1_095],
  ratingDays: [1, 30],
  ratingsForAverage: [10, 1_000],
  ratingsShownFrom: [1, 20],
  ratingsPerChange: [1, 20],
  complaintDays: [1, 30],
  complaintAnswerHours: [1, 168],
  otherSideHours: [1, 72],
  lostItemMinutes: [10, 1_440],
  chatDaysAfterComplaint: [1, 365],
  suspendedNumberDays: [30, 1_095],
  signalDrives: [1, 100],
  signalDriveDays: [1, 90],
  signalDriveMetres: [100, 20_000],
  signalPairRides: [2, 100],
  signalPairDays: [1, 90],
  signalAccounts: [2, 100],
  signalAccountDays: [1, 90],
  signalJumps: [1, 100],
  signalJumpKmh: [100, 2_000],
  signalCancels: [2, 100],
  signalCancelDays: [1, 90],
  signalAverageTenths: [11, 50],
  signalRatings: [5, 1_000],
  callRingSeconds: [15, 90],
  callReconnectSeconds: [5, 60],
  freeCancelMinutes: [0, 15],
  captainLateMinutes: [1, 30],
  carNearerMetres: [0, 1_000],
  penaltiesBeforeTalk: [1, 10],
  waitingMinutePrice: [1_00, 100_00],
  waitingMostMinutes: [1, 60],
};

/** What makes a ride dearer for its customer: a higher value, or a lower one. */
const DEARER: Partial<Record<keyof Settings, 'higher' | 'lower'>> = {
  ...{ waitingMinutePrice: 'higher', waitingMostMinutes: 'higher', captainLateMinutes: 'higher' },
  aleppoStopRestPercent: 'higher',
  ...{ noShowMinutes: 'lower', freeCancelMinutes: 'lower', carNearerMetres: 'lower' },
};
const isDearer = (name: keyof Settings, value: unknown, than: unknown): boolean =>
  DEARER[name] === 'higher'
    ? Number(value) > Number(than)
    : DEARER[name] === 'lower' && Number(value) < Number(than);

/** What `pnpm setting` changes besides the numbers: one line of words, and how long it may be. */
export const LINES = { officeAddress: 80, officeHours: 80 } as const satisfies Partial<
  Record<keyof Settings, number>
>;

/** Three falling numbers, and what each may be. */
export const FALLING = { documentWarningDays: [1, 90] } as const satisfies Partial<
  Record<keyof Settings, readonly [number, number]>
>;

/** What it switches on and off. */
export const SWITCHES = ['joiningOpen', 'callsOpen'] as const satisfies (keyof Settings)[];

export type SettingChange<Name extends keyof Settings> = {
  name: Name;
  value: Settings[Name];
  /** Left out, the change takes effect now, by the clock of the database. */
  effectiveAt?: Date;
  madeBy: string;
  reason: string;
};

/** The value in effect at a moment; now, by the clock of the database, when none is given. */
export async function settingAt<Name extends keyof Settings>(
  db: Kysely<DB>,
  name: Name,
  moment?: Date,
): Promise<Settings[Name]> {
  const value = moment ? sql`setting_at(${name}, ${moment})` : sql`setting_at(${name})`;
  // The `null` of a setting without a value and a setting that does not exist look the same out here.
  const { rows } = await sql<{ value: Settings[Name]; missing: boolean }>`
    select value, value is null as missing from (select ${value} as value) as found`.execute(db);
  const [row] = rows;
  if (!row || row.missing) throw new Error(`The setting ${name} has no starting value`);
  return row.value;
}

/** Several numbers at once, as they are now. */
export async function numbersNow<Name extends keyof Numbers>(
  db: Kysely<DB>,
  ...names: Name[]
): Promise<Record<Name, number>> {
  const { rows } = await sql<{ name: Name; value: number | null }>`
    select name, setting_at(name) as value from unnest(${names}::text[]) as name`.execute(db);
  const missing = rows.find(({ value }) => value === null);
  if (missing) throw new Error(`The setting ${missing.name} has no starting value`);
  return Object.fromEntries(rows.map(({ name, value }) => [name, value])) as Record<Name, number>;
}

/** One change of a setting after the other, so that the log has the value that was really there. */
export const lockSetting = (db: Kysely<DB>, name: keyof Settings) =>
  sql`select pg_advisory_xact_lock(hashtext(${`setting ${name}`}))`.execute(db);

/** The database refuses a change in the past and a value that the setting cannot have. */
export async function changeSetting<Name extends keyof Settings>(
  db: Kysely<DB>,
  { name, value, effectiveAt, madeBy, reason }: SettingChange<Name>,
): Promise<void> {
  try {
    await db
      .insertInto('setting_changes')
      .values({ name, value: JSON.stringify(value), effective_at: effectiveAt, made_by: madeBy, reason })
      .execute();
  } catch (error) {
    throw asProblem(error);
  }
}

/** The last line that does not count yet, also when it only says again what stands now: somebody took a change back. */
async function lineToCome<Name extends keyof Settings>(
  db: Kysely<DB>,
  name: Name,
): Promise<{ value: Settings[Name]; startsAt: Date; isSame: boolean } | null> {
  const { rows } = await sql<{ value: Settings[Name]; starts_at: Date; is_same: boolean }>`
    select value, effective_at as starts_at, value = setting_at(name) as is_same from setting_changes
    where name = ${name} and effective_at > clock_timestamp()
    order by effective_at desc, number desc limit 1`.execute(db);
  const [row] = rows;
  return row ? { value: row.value, startsAt: row.starts_at, isSame: row.is_same } : null;
}

/** A change that somebody saved and that does not count yet. Null when nothing will change. */
export async function pendingOf<Name extends keyof Settings>(
  db: Kysely<DB>,
  name: Name,
): Promise<{ value: Settings[Name]; startsAt: Date } | null> {
  const line = await lineToCome(db, name);
  return line && !line.isSame ? { value: line.value, startsAt: line.startsAt } : null;
}

/**
 * Saves what somebody wants from now on. What makes a ride dearer begins with the next Syrian day, so that a customer
 * who reads the rules in the morning is charged by them in the evening (INV-8); everything else counts at once, and
 * takes along what would have changed at midnight. Returns from when on it counts, or null when nothing changed.
 * Whoever calls it holds `lockSetting`.
 */
export async function saveSetting<Name extends keyof Settings>(
  db: Kysely<DB>,
  { name, value, madeBy, reason }: Omit<SettingChange<Name>, 'effectiveAt'>,
): Promise<{ old: Settings[Name]; startsAt: Date | null } | null> {
  const same = (one: unknown, other: unknown) => JSON.stringify(one) === JSON.stringify(other);
  const old = await settingAt(db, name);
  const line = await lineToCome(db, name);
  if (same(value, line ? line.value : old)) return null;
  const change = { name, value, madeBy, reason };
  if (isDearer(name, value, old)) {
    const { startsAt } = await clockOf(db, 'midnight');
    await changeSetting(db, { ...change, effectiveAt: startsAt });
    return { old, startsAt };
  }
  if (!same(value, old)) await changeSetting(db, change);
  // At the same moment the later line counts. Otherwise an older one would come back at midnight.
  if (line) await changeSetting(db, { ...change, effectiveAt: line.startsAt });
  return { old, startsAt: null };
}
