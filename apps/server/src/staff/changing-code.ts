// The changing code of an app on the phone: RFC 6238 with what every such app understands, which is
// SHA-1, 6 digits and 30 seconds.
import { createHmac, timingSafeEqual } from 'node:crypto';

const STEP_SECONDS = 30;
const DIGITS = 6;
const SIX_DIGITS = /^[0-9]{6}$/;
const BASE32 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';

/** What a person can type and a phone can read. */
export function base32(secret: Buffer): string {
  const bits = [...secret].map((byte) => byte.toString(2).padStart(8, '0')).join('');
  return (bits.match(/.{1,5}/g) ?? [])
    .map((five) => BASE32[Number.parseInt(five.padEnd(5, '0'), 2)])
    .join('');
}

export const stepOf = (moment: number): number => Math.floor(moment / 1000 / STEP_SECONDS);

export function codeAt(secret: Buffer, step: number): string {
  const counter = Buffer.alloc(8);
  counter.writeBigUInt64BE(BigInt(step));
  const hash = createHmac('sha1', secret).update(counter).digest();
  const offset = hash.readUInt8(hash.length - 1) & 15;
  const number = (hash.readUInt32BE(offset) & 0x7fffffff) % 10 ** DIGITS;
  return String(number).padStart(DIGITS, '0');
}

/** The step a code belongs to. One before and one after count too, because clocks differ and typing takes time. */
export function matchingStep(secret: Buffer, code: string, moment = Date.now()): number | undefined {
  // Six other letters can be more than six bytes. Comparing those fails, and the error would tell that
  // the password before it was right.
  if (!SIX_DIGITS.test(code)) return undefined;
  const now = stepOf(moment);
  const typed = Buffer.from(code);
  // All three, whichever fits, so that the time says nothing.
  return [now, now - 1, now + 1].filter((step) =>
    timingSafeEqual(Buffer.from(codeAt(secret, step)), typed),
  )[0];
}

/** What the app on the phone reads from the picture. */
export const phoneAddress = (secret: Buffer, email: string): string =>
  `otpauth://totp/${encodeURIComponent(`Nawaina:${email}`)}?secret=${base32(secret)}&issuer=Nawaina`;
