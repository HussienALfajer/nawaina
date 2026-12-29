// S-016: what the acceptance tests of the server and of the admin panel share: an invented person who comes
// to the office, their invented papers, and a reviewer who sends what the panel sends.
import { randomInt, randomUUID } from 'node:crypto';
import type { TestEnvironment } from '../src/index.ts';
import { type Answer, codesFor, inventedNumber } from './phones.ts';
import { type Staff, send } from './staff.ts';

export type Kind =
  | 'portrait'
  | 'criminalRecord'
  | 'identityCard'
  | 'drivingLicence'
  | 'carPapers'
  | 'carPhotos'
  | 'insurance'
  | 'transportPermit'
  | 'ownerConsent'
  | 'ownerIdentityCard';
/** The table of the spec: how many pictures each paper has. */
export const PICTURES: Record<Kind | 'agreement' | 'signedConsent', number> = {
  ...{ portrait: 1, criminalRecord: 1, identityCard: 2, drivingLicence: 2, carPapers: 2, carPhotos: 4 },
  ...{ insurance: 1, transportPermit: 1, ownerConsent: 1, ownerIdentityCard: 2, agreement: 1 },
  signedConsent: 1,
};
/** Those that carry the day on which they end. The criminal record carries the day on which it was issued. */
const ENDING: Kind[] = ['identityCard', 'drivingLicence', 'insurance', 'transportPermit'];

/** Eight points of one colour, so that nobody's paper enters the repository. */
export const RED =
  '/9j/4AAQSkZJRgABAQAAAQABAAD/2wBDABsSFBcUERsXFhceHBsgKEIrKCUlKFE6PTBCYFVlZF9VXVtqeJmBanGQc1tdhbWGkJ6jq62rZ4C8ybqmx5moq6T/2wBDARweHigjKE4rK06kbl1upKSkpKSkpKSkpKSkpKSkpKSkpKSkpKSkpKSkpKSkpKSkpKSkpKSkpKSkpKSkpKSkpKT/wAARCAAIAAgDASIAAhEBAxEB/8QAFQABAQAAAAAAAAAAAAAAAAAAAAT/xAAUEAEAAAAAAAAAAAAAAAAAAAAA/8QAFQEBAQAAAAAAAAAAAAAAAAAABAb/xAAUEQEAAAAAAAAAAAAAAAAAAAAA/9oADAMBAAIRAxEAPwCAANSP/9k=';
export const BLUE =
  '/9j/4AAQSkZJRgABAQAAAQABAAD/2wBDABsSFBcUERsXFhceHBsgKEIrKCUlKFE6PTBCYFVlZF9VXVtqeJmBanGQc1tdhbWGkJ6jq62rZ4C8ybqmx5moq6T/2wBDARweHigjKE4rK06kbl1upKSkpKSkpKSkpKSkpKSkpKSkpKSkpKSkpKSkpKSkpKSkpKSkpKSkpKSkpKSkpKSkpKT/wAARCAAIAAgDASIAAhEBAxEB/8QAFQABAQAAAAAAAAAAAAAAAAAAAAX/xAAUEAEAAAAAAAAAAAAAAAAAAAAA/8QAFQEBAQAAAAAAAAAAAAAAAAAAAwb/xAAUEQEAAAAAAAAAAAAAAAAAAAAA/9oADAMBAAIRAxEAPwCEApAv/9k=';
export const WEBP = 'UklGRjIAAABXRUJQVlA4ICYAAACQAQCdASoIAAgABABoJaACdLoAA5gA/uuOX18yzhfz+N5vNasQAA==';

/** The same picture as a phone would send it: with the place where it was taken in its margin. */
export function withPlace(picture: string, words = 'GPSLatitude 36.5863 GPSLongitude 37.0461'): string {
  const bytes = Buffer.from(picture, 'base64');
  const said = Buffer.concat([Buffer.from('Exif\0\0'), Buffer.from(words)]);
  const head = Buffer.from([0xff, 0xe1, 0, 0]);
  head.writeUInt16BE(said.length + 2, 2);
  // Behind the picture as well, where some phones leave more.
  return Buffer.concat([bytes.subarray(0, 2), head, said, bytes.subarray(2), Buffer.from(words)]).toString(
    'base64',
  );
}

type Json = Record<string, unknown>;
export type Paper = {
  kind: Kind;
  id: string | null;
  version: number | null;
  state: 'missing' | 'arriving' | 'sent' | 'accepted' | 'sentBack' | 'toBring';
  reason: string | null;
  date: string | null;
  isValid: boolean;
};
export type Application = Json & {
  id: string;
  number: string;
  version: number;
  state: string;
  papers: Paper[];
  hiddenNumber: string;
  sameCar: { id: string; name: string }[];
};

/** A request of the panel, and what came back. */
export async function office(
  nawaina: TestEnvironment,
  { cookie }: Pick<Staff, 'cookie'>,
  method: string,
  path: string,
  body?: unknown,
  key?: string,
): Promise<Answer> {
  const answer = await send(nawaina, method, `admin/${path}`, { cookie, body, ...(key && { key }) });
  const text = await answer.text();
  return { status: answer.status, body: text ? JSON.parse(text) : {} };
}
export function good<Body = Json>({ status, body }: Answer): Body {
  if (status >= 300) throw new Error(`${status} ${JSON.stringify(body)}`);
  return body as Body;
}

export type About = {
  number: string;
  firstName: string;
  lastName: string;
  car: { type: 'taxi' | 'private'; model: string; colour: string; plate: string; isOwn: boolean };
};
/** With letters: six digits alone also stand somewhere in an encrypted picture, by chance. */
export const newPlate = () => `حلب ${String(randomInt(1_000_000)).padStart(6, '0')}`;
/** Fadi, who drives the yellow taxi of somebody else. */
export const fadi = (car: Partial<About['car']> = {}): About => ({
  ...{ number: inventedNumber(), firstName: 'فادي', lastName: 'سلوم' },
  car: { type: 'taxi', model: 'كيا ريو 2012', colour: 'أصفر', plate: newPlate(), isOwn: false, ...car },
});

/** The code that the office asks for arrives on the phone of the applicant. */
export async function codeOf(nawaina: TestEnvironment, reviewer: Staff, number: string): Promise<string> {
  const before = codesFor(nawaina, number).length;
  good(await office(nawaina, reviewer, 'POST', 'applications/codes', { number }));
  for (const deadline = Date.now() + 5_000; Date.now() < deadline; ) {
    const code = codesFor(nawaina, number)[before];
    if (code) return code;
    await new Promise((done) => setTimeout(done, 20));
  }
  throw new Error('No code was sent');
}

export async function openApplication(
  nawaina: TestEnvironment,
  reviewer: Staff,
  about = fadi(),
): Promise<Application & { about: About }> {
  const code = await codeOf(nawaina, reviewer, about.number);
  const body = { ...about, code, hasConsented: true };
  return {
    ...good<Application>(await office(nawaina, reviewer, 'POST', 'applications', body)),
    about,
  };
}

export const readApplication = async (nawaina: TestEnvironment, reviewer: Staff, id: string) =>
  good<Application>(await office(nawaina, reviewer, 'GET', `applications/${id}`));

export const sendPicture = (
  nawaina: TestEnvironment,
  reviewer: Staff,
  applicationId: string,
  kind: string,
  { part = 1, picture = RED, key = randomUUID() } = {},
) => office(nawaina, reviewer, 'POST', 'documents', { applicationId, kind, part, picture }, key);

/** All pictures of one paper, photographed in the office. Says how the application stands afterwards. */
export async function photograph(
  nawaina: TestEnvironment,
  reviewer: Staff,
  id: string,
  kind: keyof typeof PICTURES,
  picture = RED,
): Promise<Application> {
  let answer: Application | undefined;
  for (let part = 1; part <= PICTURES[kind]; part += 1) {
    answer = good<Application>(await sendPicture(nawaina, reviewer, id, kind, { part, picture }));
  }
  return answer as Application;
}

export function paperOf({ papers }: Application, kind: Kind): Paper {
  const paper = papers.find((one) => one.kind === kind);
  if (!paper) throw new Error(`This application needs no ${kind}`);
  return paper;
}

/** The Syrian day this many days from today, by the clock of the database. */
export async function dayFromNow(nawaina: TestEnvironment, days: number): Promise<string> {
  const [row] = await nawaina.query<{ day: string }>(
    `select ((now() at time zone 'Asia/Damascus')::date + $1::int)::text as day`,
    [days],
  );
  return row?.day ?? '';
}

export const decide = (
  nawaina: TestEnvironment,
  reviewer: Staff,
  { id, version }: Pick<Paper, 'id' | 'version'>,
  what: { date?: string | null } | { reason: string },
) =>
  'reason' in what
    ? office(nawaina, reviewer, 'POST', `documents/${id}/send-back`, { version, ...what })
    : office(nawaina, reviewer, 'POST', `documents/${id}/accept`, { version, date: what.date ?? null });

/** Photographs and accepts these papers, or all but the criminal record, which is brought. */
export async function acceptPapers(
  nawaina: TestEnvironment,
  reviewer: Staff,
  application: Application,
  kinds: Kind[] = application.papers.map(({ kind }) => kind).filter((kind) => kind !== 'criminalRecord'),
): Promise<Application> {
  const nextYear = await dayFromNow(nawaina, 365);
  let now = application;
  for (const kind of kinds) {
    now = await photograph(nawaina, reviewer, application.id, kind);
    const date = ENDING.includes(kind) ? nextYear : null;
    now = good<Application>(await decide(nawaina, reviewer, paperOf(now, kind), { date }));
  }
  return now;
}

/** One step of the review on the application as it is now. */
export async function step(
  nawaina: TestEnvironment,
  reviewer: Staff,
  id: string,
  what: string,
  body: object = {},
): Promise<Answer> {
  const { version } = await readApplication(nawaina, reviewer, id);
  return office(nawaina, reviewer, 'POST', `applications/${id}/${what}`, { version, ...body });
}

/** Every step but «فعّل الكابتن». The criminal record is read and returned, or photographed. */
export async function prepare(
  nawaina: TestEnvironment,
  reviewer: Staff,
  about = fadi(),
  { withPicture = false } = {},
): Promise<Application & { about: About }> {
  const opened = await openApplication(nawaina, reviewer, about);
  await acceptPapers(nawaina, reviewer, opened);
  good(await step(nawaina, reviewer, opened.id, 'face', { isDone: true }));
  good(await step(nawaina, reviewer, opened.id, 'car', { isDone: true }));
  await photograph(nawaina, reviewer, opened.id, 'agreement');
  const issued = await dayFromNow(nawaina, -10);
  if (withPicture) {
    await photograph(nawaina, reviewer, opened.id, 'signedConsent');
    const now = await photograph(nawaina, reviewer, opened.id, 'criminalRecord');
    good(await decide(nawaina, reviewer, paperOf(now, 'criminalRecord'), { date: issued }));
  } else good(await step(nawaina, reviewer, opened.id, 'criminal-record', { date: issued }));
  return { ...(await readApplication(nawaina, reviewer, opened.id)), about };
}

export const activate = (
  nawaina: TestEnvironment,
  reviewer: Staff,
  { id, version }: Application,
  key?: string,
) => office(nawaina, reviewer, 'POST', `applications/${id}/activate`, { version }, key);
export const reject = (
  nawaina: TestEnvironment,
  reviewer: Staff,
  { id, version }: Application,
  reason = 'المقعد الخلفي بلا أحزمة',
) => office(nawaina, reviewer, 'POST', `applications/${id}/reject`, { version, reason });

export const setWords = (nawaina: TestEnvironment, name: string, value: string) =>
  nawaina.query(
    `insert into setting_changes (name, value, made_by, reason) values ($1, to_jsonb($2::text), $3, 'a test')`,
    [name, value, randomUUID()],
  );

/** The newest lines of the log, newest first, as they lie in the database. */
export const linesOf = (nawaina: TestEnvironment, about = 'people') =>
  nawaina.query<{
    id: string;
    action: string;
    staff_id: string;
    subject: string;
    old: unknown;
    new: unknown;
  }>(
    'select id, action, staff_id, subject, old, new from audit_log where kind = $1 order by id desc limit 200',
    [about],
  );

/** Every table but the two that count codes and messages for two days (D-050), as text. */
export async function everythingIn(nawaina: TestEnvironment): Promise<string> {
  const tables = await nawaina.query<{ name: string }>(
    `select tablename as name from pg_tables where schemaname = 'public' and tablename not like 'sign_in_%'
      and tablename not in ('spatial_ref_sys', 'landmarks')`,
  );
  const all = [];
  for (const { name } of tables) {
    const rows = await nawaina.query<{ row: string }>(`select to_jsonb(t)::text as row from "${name}" t`);
    all.push(...rows.map(({ row }) => row));
  }
  return all.join('\n');
}
