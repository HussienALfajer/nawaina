// S-017, AC-2, AC-4, AC-6 and AC-7: how the papers of an applicant arrive, and what may still change.
import { randomUUID } from 'node:crypto';
import type { TestEnvironment } from '@nawaina/test-environment';
import {
  BLUE,
  dayFromNow,
  decide,
  fadi,
  good,
  type Kind,
  office,
  PICTURES,
  paperOf,
  photograph,
  RED,
  readApplication,
  sendPicture,
  withPlace,
} from '@nawaina/test-environment/captains';
import {
  type Applicant,
  apply,
  beginWithCar,
  consent,
  idOf,
  openJoining,
  readJoining,
  say,
  send,
  sendAllPapers,
  sendPaper,
  sendPart,
} from '@nawaina/test-environment/joining';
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

const stateOf = async (applicant: Applicant, kind: Kind) =>
  (await readJoining(nawaina, applicant)).papers.find((paper) => paper.kind === kind);
const rowsOf = (id: string, kind: Kind) =>
  nawaina.query<{ part: number; picture: Buffer }>(
    `select p.part, p.picture from document_pictures p join documents d on d.id = p.document_id
     where d.application_id = $1 and d.kind = $2 order by p.part`,
    [id, kind],
  );
/** What the reviewer sees when they open this paper. */
const seen = async (id: string, kind: Kind) => {
  const paper = paperOf(await readApplication(nawaina, reviewer, id), kind);
  return good<{ pictures: string[] }>(await office(nawaina, reviewer, 'GET', `documents/${paper.id}`))
    .pictures;
};

test('CAP-1, CAP-4, CAP-7 the car decides which papers are asked for, in the order of the app', async () => {
  const taxi = await beginWithCar(nawaina);
  expect((await readJoining(nawaina, taxi)).papers.map(({ kind }) => kind)).toEqual([
    ...['portrait', 'identityCard', 'drivingLicence', 'criminalRecord', 'carPapers', 'insurance'],
    ...['carPhotos', 'ownerConsent', 'ownerIdentityCard'],
  ]);
  const own = await beginWithCar(nawaina, fadi({ type: 'private', colour: 'فضي', isOwn: true }));
  const kinds = (await readJoining(nawaina, own)).papers.map(({ kind }) => kind);
  expect(kinds).toHaveLength(8);
  expect(kinds).toContain('transportPermit');
});

test('AC-4 INV-11 the same picture twice is stored once, and a side taken again is the newer one', async () => {
  const applicant = await beginWithCar(nawaina);
  const id = await idOf(nawaina, applicant.number);
  const key = randomUUID();
  for (let time = 0; time < 3; time += 1) {
    good(await sendPart(nawaina, applicant, 'drivingLicence', 1, { key }));
  }
  expect(await stateOf(applicant, 'drivingLicence')).toMatchObject({ state: 'arriving', arrived: [1] });
  // The same key with another picture is a mistake, and changes nothing.
  expect(await sendPart(nawaina, applicant, 'drivingLicence', 1, { key, picture: BLUE })).toMatchObject({
    ...{ status: 409, body: { code: 'idempotency_key_reused' } },
  });
  good(await sendPart(nawaina, applicant, 'drivingLicence', 2));
  good(await sendPart(nawaina, applicant, 'drivingLicence', 1, { picture: BLUE }));
  expect(await rowsOf(id, 'drivingLicence')).toHaveLength(2);
  expect(await stateOf(applicant, 'drivingLicence')).toMatchObject({ state: 'sent', arrived: [1, 2] });

  // The first request again, long after the newer one: it did its work already and does nothing now.
  good(await sendPart(nawaina, applicant, 'drivingLicence', 1, { key }));
  await sendAllPapers(nawaina, applicant);
  good(await send(nawaina, applicant));
  const [front, back] = await seen(id, 'drivingLicence');
  expect(front).toBe(BLUE);
  expect(back).toBe(RED);
});

test('AC-4 parts that arrive at the same moment make one paper', async () => {
  const applicant = await beginWithCar(nawaina);
  const parts = Array.from({ length: PICTURES.carPhotos }, (_, index) => index + 1);
  const answers = await Promise.all(
    [...parts, ...parts].map((part) => sendPart(nawaina, applicant, 'carPhotos', part)),
  );
  expect(answers.map(({ status }) => status).filter((status) => status >= 300)).toEqual([]);
  expect(await stateOf(applicant, 'carPhotos')).toMatchObject({ state: 'sent', arrived: parts });
});

test('INV-10 only a real picture is stored, encrypted and without the place where it was taken', async () => {
  const applicant = await beginWithCar(nawaina);
  const id = await idOf(nawaina, applicant.number);
  const wrong = Buffer.from('<script>alert(1)</script>').toString('base64');
  expect(await sendPart(nawaina, applicant, 'insurance', 1, { picture: wrong })).toMatchObject({
    ...{ status: 400, body: { code: 'picture_unreadable' } },
  });
  const large = Buffer.concat([Buffer.from(RED, 'base64'), Buffer.alloc(601 * 1024)]).toString('base64');
  expect(await sendPart(nawaina, applicant, 'insurance', 1, { picture: large })).toMatchObject({
    ...{ status: 413, body: { code: 'picture_too_large' } },
  });
  for (const part of [0, 2, 'x']) {
    expect((await sendPart(nawaina, applicant, 'insurance', part as number)).status).toBe(400);
  }
  good(await sendPart(nawaina, applicant, 'insurance', 1, { picture: withPlace(BLUE) }));
  const [row] = await rowsOf(id, 'insurance');
  expect(row?.picture.includes(Buffer.from(BLUE, 'base64').subarray(0, 40))).toBe(false);
  await sendAllPapers(nawaina, applicant);
  good(await send(nawaina, applicant));
  const [shown = ''] = await seen(id, 'insurance');
  expect(Buffer.from(shown, 'base64').toString('latin1')).not.toContain('GPS');
});

test('LAW-7 no picture of a criminal record before its own written consent', async () => {
  const applicant = await beginWithCar(nawaina);
  const id = await idOf(nawaina, applicant.number);
  expect((await sendPart(nawaina, applicant, 'criminalRecord', 1)).status).toBe(409);
  expect(await rowsOf(id, 'criminalRecord')).toEqual([]);
  good(await consent(nawaina, applicant));
  good(await sendPart(nawaina, applicant, 'criminalRecord', 1));
  const consents = await nawaina.query(
    `select how, version, given_to from consents where application_id = $1 and which = 'criminalRecord'`,
    [id],
  );
  expect(consents).toEqual([{ how: 'app', version: '2026-12-29', given_to: null }]);
});

test('AC-6 whoever brings the criminal record to the interview can send the application', async () => {
  const applicant = await beginWithCar(nawaina);
  good(await consent(nawaina, applicant, false));
  expect(await stateOf(applicant, 'criminalRecord')).toMatchObject({ state: 'toBring' });
  expect(
    await nawaina.query(`select 1 from consents where application_id = $1 and which = 'criminalRecord'`, [
      await idOf(nawaina, applicant.number),
    ]),
  ).toEqual([]);
  await sendAllPapers(nawaina, applicant, { brings: true });
  good(await send(nawaina, applicant));
  expect(await readJoining(nawaina, applicant)).toMatchObject({ state: 'sent' });
  // They may think again as long as nobody has decided.
  good(await consent(nawaina, applicant));
  good(await sendPart(nawaina, applicant, 'criminalRecord', 1));
  expect(await stateOf(applicant, 'criminalRecord')).toMatchObject({ state: 'sent' });
});

test('AC-6 whoever changes their mind about the consent leaves no picture behind', async () => {
  const applicant = await beginWithCar(nawaina);
  good(await consent(nawaina, applicant));
  good(await sendPart(nawaina, applicant, 'criminalRecord', 1));
  good(await consent(nawaina, applicant, false));
  expect(await rowsOf(await idOf(nawaina, applicant.number), 'criminalRecord')).toEqual([]);
  expect(await stateOf(applicant, 'criminalRecord')).toMatchObject({ state: 'toBring' });
});

test('LAW-7 a consent that was taken back counts for nobody, until there is another one', async () => {
  const applicant = await apply(nawaina, fadi(), { brings: true });
  const { id } = applicant;
  // Agreed, and then brings it after all without having photographed it.
  good(await consent(nawaina, applicant));
  expect(await readApplication(nawaina, reviewer, id)).toMatchObject({ hasSignedConsent: true });
  good(await consent(nawaina, applicant, false));
  expect((await sendPart(nawaina, applicant, 'criminalRecord', 1)).status).toBe(409);
  expect(await readApplication(nawaina, reviewer, id)).toMatchObject({ hasSignedConsent: false });
  expect((await sendPicture(nawaina, reviewer, id, 'criminalRecord')).status).toBe(409);
  const insert = nawaina.query(
    `insert into document_pictures (document_id, part, picture)
     select id, 1, $2 from documents where application_id = $1 and kind = 'criminalRecord'`,
    [id, Buffer.alloc(200)],
  );
  await expect(insert).rejects.toThrow('transition_refused');
  expect(await rowsOf(id, 'criminalRecord')).toEqual([]);
  // Signed by hand at the interview: a new consent, which can be shown.
  await photograph(nawaina, reviewer, id, 'signedConsent');
  await photograph(nawaina, reviewer, id, 'criminalRecord');
  const consents = await nawaina.query(
    `select how, is_given from consents where application_id = $1 and which = 'criminalRecord' order by id`,
    [id],
  );
  expect(consents).toEqual([
    { how: 'app', is_given: true },
    { how: 'app', is_given: false },
    { how: 'paper', is_given: true },
  ]);
});

test('a stranger hears nothing about a picture', async () => {
  const answer = await sendPart(nawaina, { token: 'nobody' }, 'portrait', 1, { picture: 'bm8gcGljdHVyZQ==' });
  expect(answer.status).toBe(401);
});

test('an application with a missing paper, name or car is not sent, and a sent one is sent once', async () => {
  const applicant = await beginWithCar(nawaina);
  expect((await send(nawaina, applicant)).status).toBe(409);
  await sendAllPapers(nawaina, applicant);
  good(await send(nawaina, applicant));
  const { version } = await readApplication(nawaina, reviewer, await idOf(nawaina, applicant.number));
  good(await send(nawaina, applicant));
  expect(await readApplication(nawaina, reviewer, await idOf(nawaina, applicant.number))).toMatchObject({
    ...{ version, state: 'sent', openedBy: null, stage: 'toReview' },
  });
});

test('from the sending on names, car and papers under review are fixed', async () => {
  const applicant = await apply(nawaina);
  expect((await say(nawaina, applicant, { firstName: 'فؤاد' })).status).toBe(409);
  expect((await sendPart(nawaina, applicant, 'identityCard', 1, { picture: BLUE })).status).toBe(409);
  expect((await seen(applicant.id, 'identityCard'))[0]).toBe(RED);
  expect(await readJoining(nawaina, applicant)).toMatchObject({ firstName: 'فادي' });
});

test('before the sending another plate, type or owner erases the papers of the car, and a name does not', async () => {
  const applicant = await beginWithCar(nawaina);
  const { car } = applicant.about;
  const all = async () => {
    for (const kind of ['portrait', 'insurance', 'ownerConsent'] as const)
      await sendPaper(nawaina, applicant, kind);
  };
  await all();
  // Another colour, or the same plate written in another way, is the same car.
  good(await say(nawaina, applicant, { firstName: 'فؤاد', car: { ...car, colour: 'أبيض' } }));
  expect(await stateOf(applicant, 'insurance')).toMatchObject({ state: 'sent' });
  for (const other of [{ plate: fadi().car.plate }, { type: 'private' as const }, { isOwn: true }]) {
    good(await say(nawaina, applicant));
    await all();
    good(await say(nawaina, applicant, { car: { ...car, ...other } }));
    const { papers } = await readJoining(nawaina, applicant);
    expect(papers.find(({ kind }) => kind === 'insurance')).toMatchObject({ state: 'missing' });
    expect(papers.find(({ kind }) => kind === 'portrait')).toMatchObject({ state: 'sent' });
    expect(await rowsOf(await idOf(nawaina, applicant.number), 'insurance')).toEqual([]);
    expect(await rowsOf(await idOf(nawaina, applicant.number), 'ownerConsent')).toEqual([]);
  }
});

test('AC-7 a paper that was sent back is read with its reason, and that one alone can be sent', async () => {
  const applicant = await apply(nawaina);
  const { id } = applicant;
  const now = await readApplication(nawaina, reviewer, id);
  const date = await dayFromNow(nawaina, 365);
  const accepted = good<typeof now>(await decide(nawaina, reviewer, paperOf(now, 'identityCard'), { date }));
  const reason = 'الصورة غير واضحة';
  good(await decide(nawaina, reviewer, paperOf(accepted, 'drivingLicence'), { reason }));
  expect(await stateOf(applicant, 'drivingLicence')).toMatchObject({ state: 'sentBack', reason });
  // The day that the reviewer read stays with us until the activation.
  expect(JSON.stringify(await readJoining(nawaina, applicant))).not.toContain(date);

  for (const kind of ['identityCard', 'insurance'] as const) {
    expect((await sendPart(nawaina, applicant, kind, 1)).status, kind).toBe(409);
  }
  const key = randomUUID();
  good(await sendPart(nawaina, applicant, 'drivingLicence', 1, { picture: BLUE }));
  expect(await stateOf(applicant, 'drivingLicence')).toMatchObject({ state: 'arriving', arrived: [1] });
  good(await sendPart(nawaina, applicant, 'drivingLicence', 2, { picture: BLUE, key }));
  expect(await stateOf(applicant, 'drivingLicence')).toMatchObject({ state: 'sent', reason: null });
  // The answer to the last side was lost: the same request is still good news, also under review.
  good(await sendPart(nawaina, applicant, 'drivingLicence', 2, { picture: BLUE, key }));
  expect(await seen(id, 'drivingLicence')).toEqual([BLUE, BLUE]);
});
