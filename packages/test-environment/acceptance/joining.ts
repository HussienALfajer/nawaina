// S-017: what a phone of an applicant sends, for the acceptance tests of the server.
import { randomUUID } from 'node:crypto';
import type { TestEnvironment } from '../src/index.ts';
import { type About, fadi, type Kind, PICTURES, RED } from './captains.ts';
import { type Answer, ask, codeFor, enter } from './phones.ts';

export const JOINING_CONSENT = '2026-12-29';
export const CRIMINAL_RECORD_CONSENT = '2026-12-29';

export type PaperOnPhone = {
  kind: Kind;
  state: 'missing' | 'arriving' | 'sent' | 'accepted' | 'sentBack' | 'toBring';
  pictures: number;
  arrived: number[];
  reason: string | null;
};
export type Joining = {
  state: 'draft' | 'sent' | 'rejected' | 'activated';
  firstName: string | null;
  lastName: string | null;
  car: About['car'] | null;
  papers: PaperOnPhone[];
  interview: { at: string; note: string | null } | null;
  reason: string | null;
  officeAddress: string | null;
};
export type Applicant = { number: string; token: string; about: About };

const good = <Body>({ status, body }: Answer): Body => {
  if (status >= 300) throw new Error(`${status} ${JSON.stringify(body)}`);
  return body as Body;
};

export const openJoining = (nawaina: TestEnvironment, isOpen = true) =>
  nawaina.query(
    `insert into setting_changes (name, value, made_by, reason) values ('joiningOpen', $1::jsonb, $2, 'a test')`,
    [String(isOpen), randomUUID()],
  );

/** Number and code. What comes back is a session, or for somebody new the short sign-up of the code. */
export const comeIn = async (nawaina: TestEnvironment, number: string) =>
  good<{ token: string; person: object | null; joining?: Joining | null }>(
    await enter(nawaina, number, await codeFor(nawaina, number, 'captain'), 'captain'),
  );

export const start = (nawaina: TestEnvironment, token: string, key?: string) =>
  ask(nawaina, 'POST', 'joining', { token, body: { consentVersion: JOINING_CONSENT }, ...(key && { key }) });

export const readJoining = async (nawaina: TestEnvironment, { token }: Pick<Applicant, 'token'>) =>
  good<Joining>(await ask(nawaina, 'GET', 'joining', { token }));

/** «ابدأ الطلب». Nothing is said about the person yet. */
export async function begin(nawaina: TestEnvironment, about = fadi()): Promise<Applicant> {
  const { token } = await comeIn(nawaina, about.number);
  const started = good<{ token: string }>(await start(nawaina, token));
  return { number: about.number, token: started.token, about };
}

export const say = (
  nawaina: TestEnvironment,
  { token, about }: Applicant,
  more: { firstName?: string; car?: About['car'] | null } = {},
) => {
  const { firstName, lastName, car } = about;
  return ask(nawaina, 'PUT', 'joining', { token, body: { firstName, lastName, car, ...more } });
};

/** With names and a car, so that the papers are known. */
export async function beginWithCar(nawaina: TestEnvironment, about = fadi()): Promise<Applicant> {
  const applicant = await begin(nawaina, about);
  good(await say(nawaina, applicant));
  return applicant;
}

export const consent = (nawaina: TestEnvironment, { token }: Pick<Applicant, 'token'>, isGiven = true) =>
  ask(nawaina, 'POST', 'joining/consents', { token, body: { isGiven, version: CRIMINAL_RECORD_CONSENT } });

export const sendPart = (
  nawaina: TestEnvironment,
  { token }: Pick<Applicant, 'token'>,
  kind: string,
  part: number,
  { picture = RED, key = randomUUID() } = {},
) => ask(nawaina, 'PUT', `joining/documents/${kind}/pictures/${part}`, { token, body: { picture }, key });

export async function sendPaper(
  nawaina: TestEnvironment,
  applicant: Pick<Applicant, 'token'>,
  kind: Kind,
  picture = RED,
): Promise<void> {
  for (let part = 1; part <= PICTURES[kind]; part += 1) {
    good(await sendPart(nawaina, applicant, kind, part, { picture }));
  }
}

/** Every paper, and with `brings` the criminal record is left for the interview. */
export async function sendAllPapers(
  nawaina: TestEnvironment,
  applicant: Applicant,
  { brings = false } = {},
): Promise<void> {
  good(await consent(nawaina, applicant, !brings));
  for (const { kind, state } of (await readJoining(nawaina, applicant)).papers) {
    if (state === 'missing') await sendPaper(nawaina, applicant, kind);
  }
}

export const send = (nawaina: TestEnvironment, { token }: Pick<Applicant, 'token'>) =>
  ask(nawaina, 'POST', 'joining/send', { token, body: {} });
export const withdraw = (nawaina: TestEnvironment, { token }: Pick<Applicant, 'token'>, key?: string) =>
  ask(nawaina, 'DELETE', 'joining', { token, ...(key && { key }) });
export const again = (nawaina: TestEnvironment, { token }: Pick<Applicant, 'token'>) =>
  ask(nawaina, 'POST', 'joining/again', { token, body: { consentVersion: JOINING_CONSENT } });

/** An application that waits for a reviewer, as «أرسل الطلب» leaves it. */
export async function apply(
  nawaina: TestEnvironment,
  about = fadi(),
  options: { brings?: boolean } = {},
): Promise<Applicant & { id: string }> {
  const applicant = await beginWithCar(nawaina, about);
  await sendAllPapers(nawaina, applicant, options);
  good(await send(nawaina, applicant));
  return { ...applicant, id: await idOf(nawaina, about.number) };
}

export async function idOf(nawaina: TestEnvironment, number: string): Promise<string> {
  const [row] = await nawaina.query<{ id: string }>(
    'select id from applications where phone = $1 order by created_at desc limit 1',
    [number],
  );
  if (!row) throw new Error('This number has no application');
  return row.id;
}
