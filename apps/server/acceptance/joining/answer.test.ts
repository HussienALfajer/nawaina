// S-017, AC-8 to AC-12: the answer of the office, the first minute of a captain, and every way out.
import type { TestEnvironment } from '@nawaina/test-environment';
import {
  activate,
  decide,
  everythingIn,
  fadi,
  good,
  linesOf,
  office,
  openApplication,
  paperOf,
  prepare,
  readApplication,
  reject,
  setWords,
  step,
} from '@nawaina/test-environment/captains';
import {
  again,
  apply,
  begin,
  beginWithCar,
  comeIn,
  idOf,
  type Joining,
  openJoining,
  readJoining,
  say,
  send,
  sendAllPapers,
  sendPart,
  withdraw,
} from '@nawaina/test-environment/joining';
import { ask, newCaptain } from '@nawaina/test-environment/phones';
import type { Staff } from '@nawaina/test-environment/staff';
import { afterAll, beforeAll, expect, test } from 'vitest';
import { startOffice } from '../captains/world.ts';

let nawaina: TestEnvironment;
let reviewer: Staff;
beforeAll(async () => {
  ({ nawaina, reviewer } = await startOffice());
  await openJoining(nawaina);
});
afterAll(() => nawaina?.close());

const ended = { status: 401, body: { code: 'signed_out' } };
const stateOf = async (id: string) =>
  (await nawaina.query<{ state: string }>('select state from applications where id = $1', [id]))[0]?.state;
const strange = () => ({ ...fadi(), firstName: 'سنمار', lastName: 'العجيب' });
const wordsOf = ({ number, firstName, lastName, car }: ReturnType<typeof fadi>) => [
  ...[number, firstName, lastName, car.plate, car.plate.replace(' ', '')],
];
/** Nothing of this person is in any table, and no picture hangs at the application. */
async function expectGone(id: string, about: ReturnType<typeof fadi>) {
  expect(await stateOf(id)).toBe('erased');
  expect(await nawaina.query('select 1 from documents where application_id = $1', [id])).toEqual([]);
  const all = await everythingIn(nawaina);
  for (const word of wordsOf(about)) expect(all, word).not.toContain(word);
}
/** An applicant who stands before the last button of the reviewer, signed in on their phone. */
async function ready(about = fadi()) {
  const application = await prepare(nawaina, reviewer, about);
  const { token } = await comeIn(nawaina, about.number);
  return { application, about, number: about.number, token };
}

test('AC-8 day, hour, place and note of the interview reach the open session, and so does a change', async () => {
  await setWords(nawaina, 'officeHours', 'من 9:00 إلى 17:00');
  const { application, token } = await ready();
  expect(await readJoining(nawaina, { token })).toMatchObject({ interview: null });
  for (const [days, note] of [
    [2, 'أحضر معك الهوية الأصلية'],
    [3, null],
  ] as const) {
    const at = new Date(Date.now() + days * 86_400_000).toISOString();
    good(await step(nawaina, reviewer, application.id, 'interview', { at, note }));
    expect(await readJoining(nawaina, { token })).toMatchObject({
      ...{ interview: { at, note }, officeAddress: 'شارع مخترع 1', officeHours: 'من 9:00 إلى 17:00' },
    });
  }
});

test('AC-9 with the activation the open session is a captain’s, without a new code', async () => {
  const { application, about, token } = await ready();
  good(await activate(nawaina, reviewer, await readApplication(nawaina, reviewer, application.id)));
  expect(await readJoining(nawaina, { token })).toMatchObject({
    ...{ state: 'activated', firstName: about.firstName, car: { type: 'taxi' } },
  });
  expect(await ask(nawaina, 'GET', 'me', { token })).toMatchObject({
    ...{ status: 200, body: { firstName: about.firstName, number: about.number } },
  });
  const work = await ask(nawaina, 'POST', 'captain/work', { token, body: { atWork: true } });
  expect(work.status).toBeLessThan(300);
  // Nothing of the application can be done any more.
  for (const answer of [
    await withdraw(nawaina, { token }),
    await send(nawaina, { token }),
    await sendPart(nawaina, { token }, 'portrait', 1),
  ]) {
    expect(answer).toMatchObject({ status: 409, body: { code: 'application_closed' } });
  }
  // A new phone ends this session like that of every captain.
  await comeIn(nawaina, about.number);
  expect(await ask(nawaina, 'GET', 'me', { token })).toMatchObject(ended);
});

test('AC-10 deleting a draft and withdrawing a sent or rejected application leaves nothing at once', async () => {
  const draft = strange();
  const begun = await beginWithCar(nawaina, draft);
  await sendAllPapers(nawaina, begun);
  const sent = strange();
  const applied = await apply(nawaina, sent);
  const refused = strange();
  const rejected = await apply(nawaina, refused);
  good(await reject(nawaina, reviewer, await readApplication(nawaina, reviewer, rejected.id)));
  const lines = (await linesOf(nawaina)).length;
  for (const [id, applicant] of [
    [await idOf(nawaina, draft.number), begun],
    [applied.id, applied],
    [rejected.id, rejected],
  ] as const) {
    good(await withdraw(nawaina, applicant));
    await expectGoneOf(id);
    // Whoever lost the answer asks again, and hears no error.
    expect((await withdraw(nawaina, applicant)).status).toBeLessThan(300);
    expect(await ask(nawaina, 'GET', 'joining', { token: applicant.token })).toMatchObject(ended);
  }
  for (const [id, about] of [
    [applied.id, sent],
    [rejected.id, refused],
  ] as const) {
    await expectGone(id, about);
  }
  // What an applicant does alone is no work of the staff.
  expect(await linesOf(nawaina)).toHaveLength(lines);
  // The same number begins again, with a new code.
  const fresh = await begin(nawaina, sent);
  expect(await readJoining(nawaina, fresh)).toMatchObject({ state: 'draft', firstName: null, papers: [] });
});
const expectGoneOf = async (id: string) => {
  expect(await stateOf(id)).toBe('erased');
  expect(await nawaina.query('select 1 from documents where application_id = $1', [id])).toEqual([]);
};

test('AC-10 a draft that nobody touched for 30 days is erased and its session is over, a younger one stays', async () => {
  const old = await beginWithCar(nawaina, strange());
  const young = await beginWithCar(nawaina);
  const id = await idOf(nawaina, old.number);
  const youngId = await idOf(nawaina, young.number);
  for (const [one, days] of [
    [id, 31],
    [youngId, 29],
  ] as const) {
    await nawaina.query(
      'update applications set changed_at = changed_at - make_interval(days => $2) where id = $1',
      [one, days],
    );
  }
  await nawaina.stopServer();
  await nawaina.startServer({ development: true, codes: 'terminal' });
  await expect.poll(() => stateOf(id), { timeout: 20_000 }).toBe('erased');
  await expectGone(id, old.about);
  expect(await ask(nawaina, 'GET', 'joining', { token: old.token })).toMatchObject(ended);
  expect(await readJoining(nawaina, young)).toMatchObject({ state: 'draft' });
  // Every change of the applicant begins the 30 days again.
  good(await sendPart(nawaina, young, 'portrait', 1));
  const [row] = await nawaina.query<{ fresh: boolean }>(
    `select changed_at > now() - interval '1 hour' as fresh from applications where id = $1`,
    [youngId],
  );
  expect(row?.fresh).toBe(true);
});

test('AC-10 what the office erases on request also ends the session on the phone', async () => {
  const { application, token } = await ready();
  const { version } = await readApplication(nawaina, reviewer, application.id);
  good(await office(nawaina, reviewer, 'POST', `applications/${application.id}/erase`, { version }));
  expect(await ask(nawaina, 'GET', 'joining', { token })).toMatchObject(ended);
  expect((await sendPart(nawaina, { token }, 'portrait', 1)).status).toBe(401);
});

test('AC-11 of a withdrawal and an activation at the same moment exactly one happens', async () => {
  const people = [];
  for (let one = 0; one < 6; one += 1) people.push(await ready());
  for (const [index, { application, number, token }] of people.entries()) {
    const race = [() => activate(nawaina, reviewer, application), () => withdraw(nawaina, { token })];
    if (index % 2) race.reverse();
    const answers = await Promise.all(race.map((run) => run()));
    if (index % 2) answers.reverse();
    const [activated, withdrawn] = answers;
    const isCaptain = (activated?.status ?? 500) < 300;
    expect([activated?.status, withdrawn?.status].filter((status = 500) => status < 300)).toHaveLength(1);
    expect(await stateOf(application.id)).toBe(isCaptain ? 'activated' : 'erased');
    expect(await nawaina.query('select 1 from captains where number = $1', [number])).toHaveLength(
      isCaptain ? 1 : 0,
    );
    expect((await ask(nawaina, 'GET', 'me', { token })).status).toBe(isCaptain ? 200 : 401);
  }
});

test('CAP-8 AC-12 whoever starts with a car that is at work hears exactly that', async () => {
  const first = await ready();
  const car = { ...first.about.car };
  const second = await ready(fadi(car));
  for (const { application } of [first, second]) {
    good(await activate(nawaina, reviewer, await readApplication(nawaina, reviewer, application.id)));
  }
  const work = (token: string) => ask(nawaina, 'POST', 'captain/work', { token, body: { atWork: true } });
  expect((await work(first.token)).status).toBeLessThan(300);
  expect(await work(second.token)).toMatchObject({ status: 409, body: { code: 'car_busy' } });
});

test('a rejection is read with its reason, and applying again takes the session and the good papers along', async () => {
  const applicant = await apply(nawaina);
  const now = await readApplication(nawaina, reviewer, applicant.id);
  // Only what somebody accepted is worth keeping.
  let paper = paperOf(now, 'portrait');
  good(await decide(nawaina, reviewer, paper, {}));
  paper = paperOf(now, 'carPhotos');
  good(await decide(nawaina, reviewer, paper, {}));
  paper = paperOf(now, 'carPapers');
  good(await decide(nawaina, reviewer, paper, {}));
  const reason = 'المقعد الخلفي بلا أحزمة';
  good(await reject(nawaina, reviewer, await readApplication(nawaina, reviewer, applicant.id), reason));
  expect(await readJoining(nawaina, applicant)).toMatchObject({ state: 'rejected', reason });

  const states = ({ papers }: Joining) => Object.fromEntries(papers.map(({ kind, state }) => [kind, state]));
  const next = good<Joining>(await again(nawaina, applicant));
  expect(next).toMatchObject({ state: 'draft', firstName: 'فادي', reason: null });
  expect(states(next)).toMatchObject({
    ...{ portrait: 'accepted', carPapers: 'accepted', carPhotos: 'missing', criminalRecord: 'missing' },
    ...{ identityCard: 'missing' },
  });
  // Pressed twice, it is still one application.
  good(await again(nawaina, applicant));
  expect(
    await nawaina.query(`select 1 from applications where phone = $1 and state = 'draft'`, [
      applicant.number,
    ]),
  ).toHaveLength(1);
  // With another car its papers are worthless, those of the person are not.
  good(await say(nawaina, applicant, { car: fadi().car }));
  expect(states(await readJoining(nawaina, applicant))).toMatchObject({
    ...{ portrait: 'accepted', carPapers: 'missing' },
  });
  // Withdrawing now also takes the rejected one before it.
  good(await withdraw(nawaina, applicant));
  await expectGoneOf(applicant.id);
});

test('a session follows its person when the office opens a new application after a rejection', async () => {
  const about = fadi();
  const { application, token } = await ready(about);
  good(await reject(nawaina, reviewer, await readApplication(nawaina, reviewer, application.id)));
  expect(await readJoining(nawaina, { token })).toMatchObject({ state: 'rejected' });
  await openApplication(nawaina, reviewer, about);
  expect(await readJoining(nawaina, { token })).toMatchObject({ state: 'sent' });
});

test('whoever became a captain by another way keeps no application on the phone', async () => {
  const applicant = await begin(nawaina);
  await newCaptain(nawaina, applicant.number);
  expect(await comeIn(nawaina, applicant.number)).toMatchObject({ person: { number: applicant.number } });
});
