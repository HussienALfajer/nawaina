import { z } from 'zod';

/** The five of the approved page «الفريق». */
export const Role = z.enum(['owner', 'support', 'phoneAgent', 'captainReviewer', 'accountant']);
export type Role = z.infer<typeof Role>;

/** What a role may do. Each slice adds the permissions that its requests ask for. */
const ALLOWED = {
  readLog: ['owner'],
  changeSettings: ['owner'],
  changePrices: ['owner'],
  changeAreas: ['owner'],
  changePlaces: ['owner'],
  readRides: ['owner', 'support', 'phoneAgent', 'accountant'],
} as const satisfies Record<string, readonly Role[]>;

export const Permission = z.enum(Object.keys(ALLOWED) as [keyof typeof ALLOWED, ...(keyof typeof ALLOWED)[]]);
export type Permission = z.infer<typeof Permission>;

export const may = (role: Role, permission: Permission): boolean =>
  (ALLOWED[permission] as readonly Role[]).includes(role);

export const permissionsOf = (role: Role): Permission[] =>
  Permission.options.filter((permission) => may(role, permission));
