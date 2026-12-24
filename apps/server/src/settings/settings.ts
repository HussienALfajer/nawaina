import type { Kysely } from 'kysely';
import type { DB } from '../database/schema.generated.ts';

/** Every number the owner may change, by its name. The starting value is in the migration that adds it. */
export type Settings = {
  /** Minor units one person may post by hand on one account in one Syrian day (MON-15). */
  manualEntryLimit: number;
};

export type SettingChange<Name extends keyof Settings> = {
  name: Name;
  value: Settings[Name];
  /** Left out, the change takes effect now, by the clock of the database. */
  effectiveAt?: Date;
  madeBy: string;
  reason: string;
};

/** The value in effect at a moment; now, when none is given. */
export async function settingAt<Name extends keyof Settings>(
  _db: Kysely<DB>,
  _name: Name,
  _moment?: Date,
): Promise<Settings[Name]> {
  throw new Error('not built yet');
}

export async function changeSetting<Name extends keyof Settings>(
  _db: Kysely<DB>,
  _change: SettingChange<Name>,
): Promise<void> {
  throw new Error('not built yet');
}
