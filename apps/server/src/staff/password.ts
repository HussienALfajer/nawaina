import { randomBytes } from 'node:crypto';
import { hash, verify } from '@node-rs/argon2';

/** Argon2id as OWASP recommends it: 19 MB, two rounds, one thread. */
const COST = { memoryCost: 19_456, timeCost: 2, parallelism: 1 };

export const SHORTEST_PASSWORD = 12;
export const LONGEST_PASSWORD = 200;

/** As a person counts letters. */
export const lengthOf = (password: string): number => [...password.normalize('NFC')].length;

export const hashPassword = (password: string): Promise<string> => hash(password.normalize('NFC'), COST);

/** The hash of a password that nobody knows. */
const nobody = hashPassword(randomBytes(32).toString('base64'));

/** Takes as long when there is no hash, so that the time does not tell whether there is an account. */
export async function isPassword(stored: string | null | undefined, password: string): Promise<boolean> {
  const fits = await verify(stored ?? (await nobody), password.normalize('NFC'));
  return fits && typeof stored === 'string';
}
