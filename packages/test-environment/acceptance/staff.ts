// S-008: what the acceptance tests of the server and of the admin panel share: invented staff, an
// app for changing codes that knows nothing of our code, and the commands as pnpm starts them.
import { spawn } from 'node:child_process';
import { createHmac, randomUUID } from 'node:crypto';
import { resolve } from 'node:path';
import type { TestEnvironment } from '../src/index.ts';

const root = resolve(import.meta.dirname, '../../..');

export type Role = 'owner' | 'support' | 'phoneAgent' | 'captainReviewer' | 'accountant';
export const PASSWORD = 'سر طويل لا يعرفه أحد 42';

const BASE32 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
const bytesOf = (secret: string) => {
  const bits = [...secret.replace(/[\s=]/g, '').toUpperCase()]
    .map((letter) => BASE32.indexOf(letter).toString(2).padStart(5, '0'))
    .join('');
  return Buffer.from((bits.match(/.{8}/g) ?? []).map((byte) => Number.parseInt(byte, 2)));
};

/** RFC 6238 as every such app does it: SHA-1, 30 seconds, 6 digits. `late` is in steps of 30 seconds. */
export function changingCode(secret: string, late = 0): string {
  const counter = Buffer.alloc(8);
  counter.writeBigUInt64BE(BigInt(Math.floor(Date.now() / 30_000) + late));
  const hash = createHmac('sha1', bytesOf(secret)).update(counter).digest();
  const at = (hash.at(-1) ?? 0) & 15;
  return String((hash.readUInt32BE(at) & 0x7fffffff) % 1_000_000).padStart(6, '0');
}

/** Waits when the current code is about to change, so that a test does not run over the edge. */
export async function atTheStartOfACode(needed = 12_000): Promise<void> {
  const left = 30_000 - (Date.now() % 30_000);
  if (left < needed) await new Promise((done) => setTimeout(done, left + 50));
}

/** A command of package.json, started as pnpm starts it, against the database of this test. */
export async function command(nawaina: TestEnvironment, name: string, args: string[], input = '') {
  const { scripts } = (await import('../../../package.json', { with: { type: 'json' } })).default;
  const [, file = ''] = /^node (\S+)$/.exec((scripts as Record<string, string>)[name] ?? '') ?? [];
  if (!file) throw new Error(`package.json has no command ${name}`);
  const child = spawn(process.execPath, [file, ...args], {
    cwd: root,
    env: { ...process.env, ...nawaina.commandEnvironment },
    stdio: ['pipe', 'pipe', 'pipe'],
    windowsHide: true,
  });
  let output = '';
  for (const stream of [child.stdout, child.stderr]) {
    stream.setEncoding('utf8').on('data', (text) => {
      output += text;
    });
  }
  // A command that needs no answers may have ended before it reads them.
  child.stdin.on('error', () => {});
  child.stdin.end(input);
  const code = await new Promise<number | null>((done) => child.once('close', done));
  return { code, output };
}

const LINK = /https?:\/\/\S+#\S+/g;

/** The one link that a command printed, and the secret in it. */
export function linkIn(output: string): { link: string; token: string } {
  const links = output.match(LINK) ?? [];
  if (links.length !== 1) throw new Error(`One link was expected:\n${output}`);
  const link = links[0] as string;
  return { link, token: link.slice(link.indexOf('#') + 1) };
}

export async function addStaff(nawaina: TestEnvironment, role: Role = 'owner', name = 'سليم') {
  const email = `${role.toLowerCase()}-${randomUUID().slice(0, 8)}@example.com`;
  const { code, output } = await command(nawaina, 'staff:add', [email, '--name', name, '--role', role]);
  if (code !== 0) throw new Error(output);
  return { email, name, role, ...linkIn(output) };
}

export const send = (
  nawaina: TestEnvironment,
  method: string,
  path: string,
  { body, key = randomUUID(), cookie }: { body?: unknown; key?: string; cookie?: string } = {},
) =>
  fetch(`${nawaina.apiUrl}/v1/${path}`, {
    method,
    headers: {
      ...(body !== undefined && { 'Content-Type': 'application/json' }),
      ...(method !== 'GET' && { 'Idempotency-Key': key }),
      ...(cookie && { Cookie: cookie }),
    },
    ...(body !== undefined && { body: JSON.stringify(body) }),
  });

/** The cookie of an answer, as a browser would send it back. */
export const cookieOf = (answer: Response) => answer.headers.getSetCookie()[0]?.split(';')[0] ?? '';

export type Staff = Awaited<ReturnType<typeof openAccount>>;

/** A person who has used their link: password chosen, phone connected with the code of 30 seconds ago. */
export async function openAccount(nawaina: TestEnvironment, role: Role = 'owner', name?: string) {
  const person = await addStaff(nawaina, role, name);
  const opened = await send(nawaina, 'POST', 'staff/links/open', { body: { token: person.token } });
  const { secret } = (await opened.json()) as { secret: string };
  // The code before this one, so that the present one is left for the test. It is taken for as long as the present
  // one lasts, so not in the last moment of that.
  await atTheStartOfACode(3_000);
  const used = await send(nawaina, 'POST', 'staff/links/use', {
    body: { token: person.token, password: PASSWORD, code: changingCode(secret, -1) },
  });
  if (used.status !== 201) throw new Error(`${used.status} ${await used.text()}`);
  const { paperCodes } = (await used.json()) as { paperCodes: string[] };
  const [row] = await nawaina.query<{ id: string }>('select id from staff where email = $1', [person.email]);
  return { ...person, id: row?.id ?? '', secret, paperCodes, cookie: cookieOf(used), password: PASSWORD };
}

export const signIn = (
  nawaina: TestEnvironment,
  data: { email: string; password: string; code: string },
  key?: string,
) => send(nawaina, 'POST', 'staff/sessions', { body: data, key });
