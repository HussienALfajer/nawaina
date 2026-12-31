// The relay of the voices (coturn). Both phones reach it and nothing behind it, and it knows nobody: a password is made
// from a secret that it shares with this server, says itself until when it is good, and is stored nowhere (AC-10).
import { createHmac } from 'node:crypto';
import { z } from 'zod';

/** No call lasts longer either. */
export const LONGEST_CALL_SECONDS = 3_600;

export const Relay = z
  .object({
    urls: z
      .array(z.string())
      .describe('To be tried one after the other. Together a phone takes the slower one.'),
    username: z.string(),
    password: z.string(),
  })
  .meta({ id: 'CallRelay' });
export type Relay = z.infer<typeof Relay>;

/** Without both of them nobody is offered a call. */
const relay = () => {
  const { RELAY_URL: url, RELAY_SECRET: secret } = process.env;
  return url && secret ? { url, secret } : null;
};
export const hasRelay = (): boolean => relay() !== null;

export function relayFor({ id, startedAt }: { id: string; startedAt: Date }, side: string): Relay | null {
  const there = relay();
  if (!there) return null;
  const until = Math.floor(startedAt.getTime() / 1_000) + LONGEST_CALL_SECONDS;
  const username = `${until}:${id}-${side}`;
  return {
    urls: ['udp', 'tcp'].map((transport) => `${there.url}?transport=${transport}`),
    username,
    // The relay checks exactly this one (RFC draft "TURN REST API"), so no stronger hash is possible.
    password: createHmac('sha1', there.secret).update(username).digest('base64'),
  };
}
