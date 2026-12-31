import { createCipheriv, createDecipheriv, createHash, createHmac, hkdfSync, randomBytes } from 'node:crypto';
import { Injectable } from '@nestjs/common';
import { inDevelopment, requiredSetting } from '../environment.ts';

/** How the value in .env.example begins. Everybody can read it. */
const EXAMPLE = 'only-for-this-computer';
const LEAST_LENGTH = 32;

const PURPOSES = [
  'totp',
  'staffLink',
  'session',
  'paper',
  'paperHash',
  'email',
  // For the two apps (phone/).
  'phoneSession',
  'code',
  'signUp',
  'address',
  // Of a ride.
  'startCode',
  // The address of a shared ride.
  'share',
  // Of applications (captains/): pictures of papers, and what a request of the panel asked for.
  'document',
  'request',
  // What the system of a phone calls it, and the number of whoever was suspended and left.
  'phoneMark',
  'suspendedNumber',
] as const;
type Purpose = (typeof PURPOSES)[number];
/** What is read again later. Everything else is only compared. */
type Hidden = 'totp' | 'startCode' | 'document' | 'share';

/**
 * What is derived from the one key of the server, SECRETS_KEY. A copy of the database alone opens no
 * account: the secrets of the phones are encrypted, and short codes and e-mails are hashed with a key.
 */
@Injectable()
export class Secrets {
  readonly #keys: Record<Purpose, Buffer>;

  constructor() {
    const key = requiredSetting('SECRETS_KEY');
    if (key.length < LEAST_LENGTH) throw new Error(`SECRETS_KEY needs ${LEAST_LENGTH} characters or more`);
    if (key.startsWith(EXAMPLE) && !inDevelopment()) {
      throw new Error('SECRETS_KEY is the public one from .env.example. This server needs its own.');
    }
    this.#keys = Object.fromEntries(
      PURPOSES.map((purpose) => [
        purpose,
        Buffer.from(hkdfSync('sha256', key, '', `nawaina ${purpose}`, 32)),
      ]),
    ) as Record<Purpose, Buffer>;
  }

  /** The same for the same words, and nobody without the key can calculate it. */
  keyed(purpose: Exclude<Purpose, Hidden>, ...words: string[]): Buffer {
    return createHmac('sha256', this.#keys[purpose]).update(JSON.stringify(words)).digest();
  }

  /** AES-256-GCM. `owner` is bound to it, so that a secret moved to another row cannot be read there. */
  encrypt(secret: Buffer, owner: string, purpose: Hidden = 'totp'): Buffer {
    const iv = randomBytes(12);
    const cipher = createCipheriv('aes-256-gcm', this.#keys[purpose], iv).setAAD(Buffer.from(owner));
    const hidden = Buffer.concat([cipher.update(secret), cipher.final()]);
    return Buffer.concat([iv, cipher.getAuthTag(), hidden]);
  }

  decrypt(stored: Buffer, owner: string, purpose: Hidden = 'totp'): Buffer {
    const decipher = createDecipheriv('aes-256-gcm', this.#keys[purpose], stored.subarray(0, 12))
      .setAAD(Buffer.from(owner))
      .setAuthTag(stored.subarray(12, 28));
    return Buffer.concat([decipher.update(stored.subarray(28)), decipher.final()]);
  }
}

/** For a token of 32 random bytes, which nobody can guess from its hash. */
export const hashOf = (token: string): Buffer => createHash('sha256').update(token).digest();
