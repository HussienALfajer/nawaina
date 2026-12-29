// S-017, AC-1 and AC-2: who may begin an application on a phone, what is stored, and what an applicant reaches.
import { randomUUID } from 'node:crypto';
import type { TestEnvironment } from '@nawaina/test-environment';
import { BLUE, everythingIn, fadi, good, openApplication } from '@nawaina/test-environment/captains';
import {
  apply,
  begin,
  beginWithCar,
  comeIn,
  type Joining,
  openJoining,
  readJoining,
  say,
  send,
  sendPaper,
  sendPart,
  start,
} from '@nawaina/test-environment/joining';
import {
  ask,
  askForCode,
  codeFor,
  codesFor,
  enter,
  inventedNumber,
  KHALED,
  newCaptain,
  newCustomer,
} from '@nawaina/test-environment/phones';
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

const applicationsOf = (number: string) =>
  nawaina.query<{ id: string; state: string }>('select id, state from applications where phone = $1', [
    number,
  ]);

test('AC-1 a number without a captain gets its code, and nothing about it is stored before the start', async () => {
  const number = inventedNumber();
  const entered = await comeIn(nawaina, number);
  expect(entered.person).toBeNull();
  expect(entered.joining ?? null).toBeNull();
  expect(await everythingIn(nawaina)).not.toContain(number);
  // The short sign-up of the code reaches nothing else.
  for (const path of ['me', 'joining', 'captain/work']) {
    expect((await ask(nawaina, 'GET', path, { token: entered.token })).status, path).toBe(401);
  }
  // Nor does it make a customer, whose app it is not.
  const customer = await ask(nawaina, 'POST', 'me', { token: entered.token, body: KHALED });
  expect(customer.status).toBe(401);
});

test('AC-1 starting makes the application, the consent with its version and a session, once', async () => {
  const number = inventedNumber();
  const { token } = await comeIn(nawaina, number);
  const refused = await ask(nawaina, 'POST', 'joining', { token, body: { consentVersion: '1999-01-01' } });
  expect(refused.status).toBe(400);
  expect(await applicationsOf(number)).toEqual([]);

  const key = randomUUID();
  const first = await start(nawaina, token, key);
  expect(first.status).toBe(201);
  // The answer was lost, or somebody pressed twice.
  for (const repeat of [key, randomUUID()]) {
    expect((await start(nawaina, token, repeat)).body.token).toBe(first.body.token);
  }
  const [application, ...others] = await applicationsOf(number);
  expect(others).toEqual([]);
  expect(application?.state).toBe('draft');
  const consents = await nawaina.query(
    'select which, how, version, given_to from consents where application_id = $1',
    [application?.id],
  );
  expect(consents).toEqual([{ which: 'joining', how: 'app', version: '2026-12-29', given_to: null }]);
  expect(await readJoining(nawaina, { token: String(first.body.token) })).toMatchObject({
    ...{ state: 'draft', firstName: null, car: null, papers: [] },
  });
});

test('AC-1 while joining is closed nobody can start, and whoever has begun goes on', async () => {
  const begun = await beginWithCar(nawaina);
  const late = await comeIn(nawaina, inventedNumber());
  await openJoining(nawaina, false);
  try {
    expect(await start(nawaina, late.token)).toMatchObject({ status: 403, body: { code: 'joining_closed' } });
    const stranger = inventedNumber();
    expect((await askForCode(nawaina, stranger, 'captain')).status).toBe(403);
    // Nobody pays for a message that leads nowhere.
    expect(codesFor(nawaina, stranger)).toEqual([]);
    expect(await applicationsOf(stranger)).toEqual([]);
    const back = await comeIn(nawaina, begun.number);
    expect(back.joining).toMatchObject({ state: 'draft', firstName: 'فادي' });
  } finally {
    await openJoining(nawaina);
  }
});

test('AC-1 the number of a captain leads to work as before, and a customer may also apply', async () => {
  const { number } = await newCaptain(nawaina);
  const entered = await comeIn(nawaina, number);
  expect(entered).toMatchObject({ person: { number } });
  const work = await ask(nawaina, 'GET', 'captain/work', { token: entered.token });
  expect(work.status).toBe(200);

  const customer = await newCustomer(nawaina);
  const both = await begin(nawaina, { ...fadi(), number: customer.number });
  expect(await readJoining(nawaina, both)).toMatchObject({ state: 'draft' });
  expect((await ask(nawaina, 'GET', 'me', { token: customer.token })).status).toBe(200);
});

test('AC-1 the same number finds its application on another phone, and the first phone is out', async () => {
  const first = await beginWithCar(nawaina);
  await sendPaper(nawaina, first, 'portrait');
  const entered = await comeIn(nawaina, first.number);
  expect(entered.person).toBeNull();
  const paper = entered.joining?.papers.find(({ kind }) => kind === 'portrait');
  expect(paper).toMatchObject({ state: 'sent' });
  expect(await ask(nawaina, 'GET', 'joining', { token: first.token })).toMatchObject({
    ...{ status: 401, body: { code: 'signed_out', reason: 'other_phone' } },
  });
});

test('AC-1 whoever began in the office follows it in the app and adds papers', async () => {
  const opened = await openApplication(nawaina, reviewer);
  const { token, joining } = await comeIn(nawaina, opened.about.number);
  expect(joining).toMatchObject({ state: 'sent', firstName: 'فادي' });
  await sendPaper(nawaina, { token }, 'insurance');
  const now = await readJoining(nawaina, { token });
  expect(now.papers.find(({ kind }) => kind === 'insurance')).toMatchObject({ state: 'sent' });
  expect(now.papers.find(({ kind }) => kind === 'criminalRecord')).toMatchObject({ state: 'toBring' });
});

test('whoever goes on in the office with another car photographs the papers of that one', async () => {
  const applicant = await beginWithCar(nawaina);
  await sendPaper(nawaina, applicant, 'portrait');
  await sendPaper(nawaina, applicant, 'insurance');
  await openApplication(nawaina, reviewer, { ...fadi(), number: applicant.number });
  const { papers } = await readJoining(nawaina, applicant);
  expect(papers.find(({ kind }) => kind === 'portrait')).toMatchObject({ state: 'sent' });
  expect(papers.find(({ kind }) => kind === 'insurance')).toMatchObject({ state: 'missing' });
});

const ofACaptain: [string, string, object?][] = [
  ['GET', 'captain/about'],
  ['GET', 'captain/work'],
  ['POST', 'captain/work', { atWork: true }],
  [
    ...(['POST', 'captain/position'] as const),
    {
      place: { longitude: 37.04, latitude: 36.58 },
      ...{ accuracy: 8, takenAt: new Date().toISOString(), sentAt: new Date().toISOString() },
    },
  ],
  ['GET', 'captain/rides'],
  ['GET', 'live'],
  ['GET', 'me'],
];

test('AC-2 an applicant reaches no page of a captain or a customer, and hears no order', async () => {
  for (const applicant of [await begin(nawaina), await apply(nawaina)]) {
    for (const [method, path, body] of ofACaptain) {
      const answer = await ask(nawaina, method, path, { token: applicant.token, ...(body && { body }) });
      expect(answer, `${method} ${path}`).toMatchObject({ status: 403, body: { code: 'not_a_captain' } });
    }
    for (const id of [randomUUID()]) {
      for (const path of [`captain/offers/${id}/accept`, `captain/offers/${id}/refuse`]) {
        const answer = await ask(nawaina, 'POST', path, { token: applicant.token, body: {} });
        expect(answer.status, path).toBe(403);
      }
    }
    for (const path of ['rides', 'rides/current', 'me/about', 'me/photo']) {
      const { status } = await ask(nawaina, 'GET', path, { token: applicant.token });
      expect([401, 403, 404], path).toContain(status);
    }
    expect(await nawaina.query('select 1 from captain_work where at_work_since is not null')).toEqual([]);
  }
});

test('AC-2 no request of an applicant touches the application of somebody else', async () => {
  const other = await apply(nawaina);
  const before = await readJoining(nawaina, other);
  const mine = await beginWithCar(nawaina, fadi({ type: 'private', isOwn: true, colour: 'فضي' }));
  // Whatever they send along: the server takes the application from the session alone.
  const about = { firstName: 'سنمار', lastName: 'العجيب', car: mine.about.car, id: other.id };
  await ask(nawaina, 'PUT', 'joining', { token: mine.token, body: { ...about, applicationId: other.id } });
  await sendPaper(nawaina, mine, 'portrait', BLUE);
  await ask(nawaina, 'DELETE', `joining?id=${other.id}`, { token: mine.token });
  expect(await readJoining(nawaina, other)).toEqual(before);
  for (const path of [`joining/${other.id}`, `admin/applications/${other.id}`, 'admin/applications']) {
    expect([401, 404], path).toContain((await ask(nawaina, 'GET', path, { token: other.token })).status);
  }
  // A captain and a customer have no application here.
  const captain = await comeIn(nawaina, (await newCaptain(nawaina)).number);
  const customer = await newCustomer(nawaina);
  for (const { token } of [captain, customer]) {
    expect((await sendPart(nawaina, { token }, 'portrait', 1)).status).toBeGreaterThanOrEqual(400);
    expect((await send(nawaina, { token })).status).toBeGreaterThanOrEqual(400);
  }
});

test('AC-2 no answer to a phone holds a picture, and what only the staff photograph is refused', async () => {
  const answers: unknown[] = [];
  const applicant = await beginWithCar(nawaina);
  answers.push(await say(nawaina, applicant));
  for (const part of [1, 2]) {
    answers.push(await sendPart(nawaina, applicant, 'identityCard', part, { picture: BLUE }));
  }
  answers.push(await ask(nawaina, 'GET', 'joining', { token: applicant.token }));
  const entered = await enter(
    nawaina,
    applicant.number,
    await codeFor(nawaina, applicant.number, 'captain'),
    'captain',
  );
  answers.push(entered);
  const all = JSON.stringify(answers);
  expect(all).toContain('identityCard');
  // The way in which every JPEG begins, and any other long run of Base64.
  expect(all).not.toContain('/9j/');
  expect(all).not.toMatch(/[A-Za-z0-9+/]{80,}/);

  const token = String(entered.body.token);
  for (const path of ['identityCard/pictures/1', 'identityCard', 'portrait/pictures/1']) {
    expect((await ask(nawaina, 'GET', `joining/documents/${path}`, { token })).status, path).toBe(404);
  }
  for (const kind of ['agreement', 'signedConsent', 'transportPermit', 'passport']) {
    expect((await sendPart(nawaina, { token }, kind, 1)).status, kind).toBeGreaterThanOrEqual(400);
  }
  const { papers } = good<Joining>(await ask(nawaina, 'GET', 'joining', { token }));
  expect(papers.filter(({ state }) => state !== 'missing').map(({ kind }) => kind)).toEqual(['identityCard']);
});
