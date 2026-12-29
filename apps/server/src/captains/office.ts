// What every decision of the panel about a person has in common.
import type { Kysely, Transaction } from 'kysely';
import type { DB } from '../database/schema.generated.ts';
import { once } from '../http/once.ts';
import { writeLog } from '../staff/audit-log.ts';
import type { Secrets } from '../staff/secrets.ts';
import type { Person } from '../staff/sessions.ts';

/** Who of the staff asks, and the key of the request (INV-11). */
export type Request = { key: string; person: Person };

/**
 * INV-11 and INV-12 together: a repeated request does nothing again, and what it asked for is kept only as
 * a hash with a key, because names, numbers, reasons and pictures must not outlive what they are about.
 */
export async function onceForOffice(
  db: Kysely<DB>,
  secrets: Secrets,
  { key, person }: Request,
  asked: object,
  work: (trx: Transaction<DB>) => Promise<void>,
): Promise<void> {
  const hash = secrets.keyed('request', JSON.stringify(asked)).toString('base64url');
  await once(db, { key, staffId: person.id, asked: { application: hash } }, async (trx) => {
    await work(trx);
    return {};
  });
}

type DistributiveOmit<Type, Key extends PropertyKey> = Type extends unknown ? Omit<Type, Key> : never;
export function logAs(
  db: Kysely<DB>,
  person: Person,
  line: DistributiveOmit<Parameters<typeof writeLog>[1], 'staffId' | 'channel'>,
): Promise<void> {
  const whole = { ...line, staffId: person.id, channel: 'panel' };
  return writeLog(db, whole as Parameters<typeof writeLog>[1]);
}
