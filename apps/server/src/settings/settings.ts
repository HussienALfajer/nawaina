import { type Kysely, sql } from 'kysely';
import { asProblem } from '../database/refusal.ts';
import type { DB } from '../database/schema.generated.ts';

/** Every number the owner may change, by its name. The starting value is in the migration that adds it. */
export type Settings = {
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
  /** How long a code for a phone works (D-050). */
  signInCodeMinutes: number;
  /** After this many wrong tries it is dead. */
  signInCodeTries: number;
  /** In a Syrian day, both apps together. */
  messagesPerNumberPerDay: number;
  /** Shared by everybody behind one address. **P** in the spec of M1.1, like the next two. */
  codesPerAddressPerHour: number;
  /** For every country but Syria, by its country code. */
  messagesPerCountryPerDay: number;
  messagesToSyriaPerDay: number;
};

/**
 * What each may be, both ends included. The constraints of the database say the same and decide; this is
 * for the message. The ranges are proposed, not decided.
 */
export const RANGES: Record<keyof Settings, readonly [number, number]> = {
  manualEntryLimit: [0, 999_999_999_999_999],
  seatHoldMinutes: [1, 9_999],
  staffTries: [3, 10],
  staffWaitMinutes: [5, 1_440],
  staffIdleHours: [1, 72],
  signInCodeMinutes: [1, 30],
  signInCodeTries: [3, 10],
  messagesPerNumberPerDay: [1, 20],
  codesPerAddressPerHour: [1, 1_000],
  messagesPerCountryPerDay: [0, 100_000],
  messagesToSyriaPerDay: [0, 100_000],
};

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
  const { rows } = await sql<{ value: Settings[Name] | null }>`select ${value} as value`.execute(db);
  const [row] = rows;
  if (!row || row.value === null) throw new Error(`The setting ${name} has no starting value`);
  return row.value;
}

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
