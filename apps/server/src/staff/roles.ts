import type { Kysely } from 'kysely';
import { z } from 'zod';
import type { DB } from '../database/schema.generated.ts';

/** The five of the approved page «الفريق». */
export const Role = z.enum(['owner', 'support', 'phoneAgent', 'captainReviewer', 'accountant']);
export type Role = z.infer<typeof Role>;
/** Nobody becomes the owner on a page, and nobody takes anything from them. */
export const GivenRole = Role.exclude(['owner']);
export type GivenRole = z.infer<typeof GivenRole>;

/** What the owner gives to a role or takes from it, on «من يستطيع ماذا؟». The table `role_permissions` holds it. */
export const Switched = z.enum([
  'readRides',
  'readCaptains',
  'reviewCaptains',
  'changePlaces',
  'readMoney',
  'changeMoney',
  'correctBalances',
  'followAlarms',
  'answerPeople',
  'decideComplaints',
  'readSignals',
  'suspendCustomers',
]);
export type Switched = z.infer<typeof Switched>;
/** The owner's alone. The database has no place for giving them to anybody. */
const OWNERS = ['readLog', 'changeSettings', 'changePrices', 'changeAreas', 'changeTeam'] as const;

export const Permission = z.enum([...OWNERS, ...Switched.options]);
export type Permission = z.infer<typeof Permission>;

/** As it is at this moment, so that a change counts from the next request on. */
export async function permissionsOf(db: Kysely<DB>, role: Role): Promise<Permission[]> {
  if (role === 'owner') return Permission.options;
  const rows = await db
    .selectFrom('role_permissions')
    .select('permission')
    .where('role', '=', role)
    .where('is_on', '=', true)
    .execute();
  return Switched.options.filter((permission) => rows.some((row) => row.permission === permission));
}

export async function may(db: Kysely<DB>, role: Role, permission: Permission): Promise<boolean> {
  return (await permissionsOf(db, role)).includes(permission);
}
