// S-018: what the acceptance tests of the server and of the admin panel share about captains who work already:
// papers that end, another car, a suspension and an appeal, as a phone and the panel send them.
import { randomUUID } from 'node:crypto';
import type { TestEnvironment } from '../src/index.ts';
import {
  type About,
  type Application,
  activate,
  dayFromNow,
  fadi,
  good,
  type Kind,
  office,
  PICTURES,
  prepare,
  RED,
} from './captains.ts';
import { ask, codeFor, enter } from './phones.ts';
import type { Captain, Json } from './rides.ts';
import type { Staff } from './staff.ts';

type Token = Pick<Captain, 'token'>;
export type Working = Captain & { about: About; name: string };

/** Somebody who came to the office with every paper, and is signed in on their phone. */
export async function newWorking(
  nawaina: TestEnvironment,
  reviewer: Staff,
  about: About = fadi(),
): Promise<Working> {
  const activated = good<Application>(
    await activate(nawaina, reviewer, await prepare(nawaina, reviewer, about)),
  );
  const { number, car } = about;
  const entered = await enter(nawaina, number, await codeFor(nawaina, number, 'captain'), 'captain');
  return {
    ...{ number, token: String(entered.body.token), id: String(activated.captainId), about },
    ...{ vehicleType: car.type, plate: car.plate, name: `${about.firstName} ${about.lastName}` },
  };
}

/** Moves the end of an accepted paper to this many Syrian days from today. */
export async function endsIn(nawaina: TestEnvironment, { id }: { id: string }, kind: Kind, days: number) {
  const day = await dayFromNow(nawaina, days);
  await nawaina.query(
    `update documents set printed_date = $3::date where captain_id = $1 and kind = $2 and state = 'accepted'`,
    [id, kind, day],
  );
  return day;
}

export type Newer = { state: string; arrived: number[]; reason: string | null };
export type AboutMe = Json & {
  car: { vehicleType: string; model: string; colour: string; plate: string };
  papers: { kind: Kind; date: string | null; daysLeft: number | null; newer: Newer | null }[];
  change:
    | (Json & { state: string; car: About['car'] | null; reason: string | null } & {
        papers: { kind: Kind; state: string; reason: string | null }[];
      })
    | null;
};
export type Appeal = {
  words: string;
  hasPicture: boolean;
  answerBy: string;
  isWithOwner: boolean;
  answer: string | null;
};
export type Now = Json & {
  atWork: boolean;
  suspension: { reason: string; paper: Kind | null; appeal: Appeal | null } | null;
  warnings: { kind: Kind; daysLeft: number; newer: string | null; reason: string | null }[];
  news: string | null;
};

export const aboutMe = async (nawaina: TestEnvironment, { token }: Token) =>
  good<AboutMe>(await ask(nawaina, 'GET', 'captain/about', { token }));
export const nowOf = async (nawaina: TestEnvironment, { token }: Token) =>
  good<Now>(await ask(nawaina, 'GET', 'captain/work', { token }));

/** One side of a newer paper, or with `ofChange` of a paper of the other car. */
export const sendSide = (
  nawaina: TestEnvironment,
  { token }: Token,
  kind: string,
  part: number,
  { picture = RED, key = randomUUID(), ofChange = false } = {},
) =>
  ask(nawaina, 'PUT', `captain/${ofChange ? 'car-change/' : ''}documents/${kind}/pictures/${part}`, {
    ...{ token, key, body: { picture } },
  });
export async function sendNewer(
  nawaina: TestEnvironment,
  captain: Token,
  kind: Kind,
  options: { picture?: string; ofChange?: boolean } = {},
): Promise<AboutMe> {
  let about = {} as AboutMe;
  for (let part = 1; part <= PICTURES[kind]; part += 1) {
    about = good<AboutMe>(await sendSide(nawaina, captain, kind, part, options));
  }
  return about;
}

export const nameCar = (nawaina: TestEnvironment, { token }: Token, car: About['car']) =>
  ask(nawaina, 'PUT', 'captain/car-change', { token, body: { car } });
export const sendChange = (nawaina: TestEnvironment, { token }: Token) =>
  ask(nawaina, 'POST', 'captain/car-change/send', { token, body: {} });
export const appeal = (
  nawaina: TestEnvironment,
  { token }: Token,
  words: string,
  { picture = null as string | null, key = randomUUID() } = {},
) => ask(nawaina, 'POST', 'captain/appeals', { token, key, body: { words, picture } });
export const showedReminder = (nawaina: TestEnvironment, { token }: Token, kind: Kind) =>
  ask(nawaina, 'POST', 'captain/reminders', { token, body: { kind } });

// The panel -------------------------------------------------------------------------------------------------

export const suspend = (
  nawaina: TestEnvironment,
  reviewer: Pick<Staff, 'cookie'>,
  { id }: { id: string },
  reason: unknown = 'طلب مبلغًا فوق السعر في رحلتين هذا الأسبوع.',
  paper: Kind | null = null,
) => office(nawaina, reviewer, 'POST', `captains/${id}/suspend`, { reason, paper });

export type Suspended = {
  id: string;
  version: number;
  captain: { id: string; name: string };
  reason: string;
  by: string | null;
  isWithOwner: boolean;
  appeal: (Appeal & { id: string; at: string }) | null;
};
export async function suspensionOf(
  nawaina: TestEnvironment,
  reviewer: Pick<Staff, 'cookie'>,
  { id }: { id: string },
): Promise<Suspended> {
  const { suspensions } = good<{ suspensions: Suspended[] }>(
    await office(nawaina, reviewer, 'GET', 'suspensions'),
  );
  const found = suspensions.find(({ captain }) => captain.id === id);
  if (!found) throw new Error('This captain is not suspended');
  return found;
}
export const restore = (
  nawaina: TestEnvironment,
  reviewer: Pick<Staff, 'cookie'>,
  { captain, version }: Pick<Suspended, 'version'> & { captain: { id: string } },
) => office(nawaina, reviewer, 'POST', `captains/${captain.id}/restore`, { version });
/** «أجب وأبقِ الإيقاف» */
export const keepSuspended = (
  nawaina: TestEnvironment,
  reviewer: Pick<Staff, 'cookie'>,
  { appeal: waiting, version }: Suspended,
  words = 'راجعنا الرحلتين، والمبلغ فوق السعر.',
) => office(nawaina, reviewer, 'POST', `appeals/${waiting?.id}/answer`, { version, words });

/** The last appeal of this captain was written so many minutes earlier. */
export const letAppealWait = (nawaina: TestEnvironment, { id }: { id: string }, minutes: number) =>
  nawaina.query(
    `update appeals set created_at = clock_timestamp() - make_interval(mins => $2)
     where id = (select a.id from appeals a join suspensions s on s.id = a.suspension_id
       where s.captain_id = $1 order by a.created_at desc limit 1)`,
    [id, minutes],
  );

export type Waiting = {
  captain: { id: string; name: string };
  isSuspended: boolean;
  kind: Kind;
  date: string | null;
  daysLeft: number | null;
  reminders: number;
  newer: { id: string; version: number; state: string } | null;
};
export const expiringOf = async (
  nawaina: TestEnvironment,
  reviewer: Pick<Staff, 'cookie'>,
  { id }: { id: string },
) =>
  good<{ papers: Waiting[] }>(await office(nawaina, reviewer, 'GET', 'expiring')).papers.filter(
    ({ captain }) => captain.id === id,
  );

type ChangePaper = { kind: Kind; id: string | null; version: number | null; state: string };
export type Changes = {
  cars: {
    id: string;
    version: number;
    captain: { id: string; name: string };
    car: About['car'];
    papers: ChangePaper[];
  }[];
  portraits: {
    captain: { id: string; name: string };
    presentId: string | null;
    newer: { id: string; version: number; state: string };
  }[];
};
export const changesOf = async (nawaina: TestEnvironment, reviewer: Pick<Staff, 'cookie'>) =>
  good<Changes>(await office(nawaina, reviewer, 'GET', 'changes'));
export async function carChangeOf(
  nawaina: TestEnvironment,
  reviewer: Pick<Staff, 'cookie'>,
  { id }: { id: string },
) {
  const found = (await changesOf(nawaina, reviewer)).cars.find(({ captain }) => captain.id === id);
  if (!found) throw new Error('No other car waits for this captain');
  return found;
}

/** Accepts a paper of a captain or of another car, or with a reason asks for another picture. */
export const judge = (
  nawaina: TestEnvironment,
  reviewer: Pick<Staff, 'cookie'>,
  { id, version }: { id: string | null; version: number | null },
  what: { date?: string | null } | { reason: string },
) =>
  'reason' in what
    ? office(nawaina, reviewer, 'POST', `captain-papers/${id}/send-back`, { version, ...what })
    : office(nawaina, reviewer, 'POST', `captain-papers/${id}/accept`, { version, date: what.date ?? null });

/** Another car of this captain with all its papers sent, and with `accepts` accepted too. */
export async function anotherCar(
  nawaina: TestEnvironment,
  reviewer: Staff,
  captain: Working,
  car: About['car'],
  { accepts = true } = {},
) {
  const named = good<AboutMe>(await nameCar(nawaina, captain, car));
  for (const { kind } of named.change?.papers ?? []) {
    await sendNewer(nawaina, captain, kind, { ofChange: true });
  }
  good(await sendChange(nawaina, captain));
  return accepts ? acceptChange(nawaina, reviewer, captain) : carChangeOf(nawaina, reviewer, captain);
}

/** Every paper of the other car that waits is accepted. The car itself is not. */
export async function acceptChange(nawaina: TestEnvironment, reviewer: Staff, captain: Working) {
  const nextYear = await dayFromNow(nawaina, 365);
  for (const paper of (await carChangeOf(nawaina, reviewer, captain)).papers) {
    const hasDate = paper.kind === 'insurance' || paper.kind === 'transportPermit';
    good(await judge(nawaina, reviewer, paper, { date: hasDate ? nextYear : null }));
  }
  return carChangeOf(nawaina, reviewer, captain);
}
export const acceptCar = (
  nawaina: TestEnvironment,
  reviewer: Pick<Staff, 'cookie'>,
  { id, version }: { id: string; version: number },
) => office(nawaina, reviewer, 'POST', `changes/${id}/accept`, { version });
export const rejectCar = (
  nawaina: TestEnvironment,
  reviewer: Pick<Staff, 'cookie'>,
  { id, version }: { id: string; version: number },
  reason = 'السيارة لا تطابق الشروط',
) => office(nawaina, reviewer, 'POST', `changes/${id}/reject`, { version, reason });
