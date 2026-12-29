// S-016, AC-10 and AC-12: what is erased, when, and what a new application takes over.
import type { TestEnvironment } from '@nawaina/test-environment';
import {
  acceptPapers,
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
} from '@nawaina/test-environment/captains';
import type { Staff } from '@nawaina/test-environment/staff';
import { afterAll, beforeAll, expect, test } from 'vitest';
import { startOffice } from './world.ts';

let nawaina: TestEnvironment;
let reviewer: Staff;
beforeAll(async () => {
  ({ nawaina, reviewer } = await startOffice());
});
afterAll(() => nawaina?.close());

/** As if everything about it had happened so much earlier. */
const letDaysPass = (id: string, days: number) =>
  nawaina.query(
    `update applications set changed_at = changed_at - make_interval(days => $2),
       decided_at = decided_at - make_interval(days => $2) where id = $1`,
    [id, days],
  );
const stateOf = async (id: string) =>
  (await nawaina.query<{ state: string }>('select state from applications where id = $1', [id]))[0]?.state;
const papersOf = (id: string) => nawaina.query('select 1 from documents where application_id = $1', [id]);
const restart = async () => {
  await nawaina.stopServer();
  await nawaina.startServer({ development: true, codes: 'terminal' });
};
const until = async (state: string, id: string) => {
  await expect.poll(() => stateOf(id), { timeout: 20_000 }).toBe(state);
};

test('AC-10 and AC-12 what is due is erased, also after days without a server, and nothing else', async () => {
  const names = { firstName: 'سنمار', lastName: 'العجيب' };
  const rejected = await prepare(nawaina, reviewer, { ...fadi(), ...names }, { withPicture: true });
  good(await reject(nawaina, reviewer, rejected));
  const recent = await prepare(nawaina, reviewer);
  good(await reject(nawaina, reviewer, recent));
  const idle = await openApplication(nawaina, reviewer, { ...fadi(), ...names });
  const waiting = await openApplication(nawaina, reviewer);
  const draft = '00000000-0000-7000-8000-000000000001';
  await nawaina.query(`insert into applications (id, phone, state) values ($1, $2, 'draft')`, [
    draft,
    fadi().number,
  ]);
  await nawaina.stopServer();
  await letDaysPass(rejected.id, 31);
  await letDaysPass(recent.id, 29);
  await letDaysPass(idle.id, 91);
  await letDaysPass(waiting.id, 89);
  await letDaysPass(draft, 31);
  await nawaina.startServer({ development: true, codes: 'terminal' });
  for (const id of [rejected.id, idle.id, draft]) await until('erased', id);
  expect(await papersOf(rejected.id)).toEqual([]);
  expect(await stateOf(recent.id)).toBe('rejected');
  expect((await papersOf(recent.id)).length).toBeGreaterThan(5);
  expect(await stateOf(waiting.id)).toBe('sent');

  const all = await everythingIn(nawaina);
  for (const { about } of [rejected, idle]) {
    for (const word of [
      about.firstName,
      about.lastName,
      about.number,
      about.car.plate,
      about.car.plate.replace(' ', ''),
    ]) {
      expect(all).not.toContain(word);
    }
  }
});

test('AC-12 «احذفه بطلب منه» erases at once, also a rejected one, and the log says who did it', async () => {
  for (const isRejected of [false, true]) {
    const about = { ...fadi(), firstName: 'سنمار', lastName: 'العجيب' };
    const ready = await prepare(nawaina, reviewer, about, { withPicture: true });
    if (isRejected) good(await reject(nawaina, reviewer, ready));
    const { version } = await readApplication(nawaina, reviewer, ready.id);
    good(await office(nawaina, reviewer, 'POST', `applications/${ready.id}/erase`, { version }));
    expect(await stateOf(ready.id)).toBe('erased');
    expect(await papersOf(ready.id)).toEqual([]);
    const all = await everythingIn(nawaina);
    for (const word of [
      about.firstName,
      about.lastName,
      about.number,
      about.car.plate,
      about.car.plate.replace(' ', ''),
    ]) {
      expect(all).not.toContain(word);
    }
    const [line] = await linesOf(nawaina);
    expect(line).toMatchObject({ action: 'application_erased', staff_id: reviewer.id, subject: ready.id });
    // The page of it is gone, and the log still opens.
    expect(await office(nawaina, reviewer, 'GET', `applications/${ready.id}`)).toMatchObject({ status: 404 });
  }
});

test('AC-12 «احذفه بطلب منه» also erases what the person had sent before and what was rejected', async () => {
  const about = { ...fadi(), firstName: 'سنمار', lastName: 'العجيب' };
  const first = await prepare(nawaina, reviewer, about, { withPicture: true });
  good(await reject(nawaina, reviewer, first));
  const second = await openApplication(nawaina, reviewer, about);
  good(
    await office(nawaina, reviewer, 'POST', `applications/${second.id}/erase`, { version: second.version }),
  );
  for (const { id } of [first, second]) {
    expect(await stateOf(id)).toBe('erased');
    expect(await papersOf(id)).toEqual([]);
  }
  const all = await everythingIn(nawaina);
  for (const word of [
    about.firstName,
    about.lastName,
    about.number,
    about.car.plate,
    about.car.plate.replace(' ', ''),
  ]) {
    expect(all).not.toContain(word);
  }
});

test('AC-10 a new application takes over the accepted papers, but no car photos and no criminal record', async () => {
  const about = fadi();
  const first = await prepare(nawaina, reviewer, about, { withPicture: true });
  good(await reject(nawaina, reviewer, first));
  const second = await openApplication(nawaina, reviewer, about);
  expect(second.id).not.toBe(first.id);
  const stateIn = (kind: Parameters<typeof paperOf>[1]) => paperOf(second, kind).state;
  for (const kind of ['portrait', 'identityCard', 'drivingLicence', 'carPapers', 'insurance'] as const) {
    expect(stateIn(kind), kind).toBe('accepted');
  }
  expect(stateIn('carPhotos')).toBe('missing');
  expect(stateIn('criminalRecord')).toBe('toBring');
  // The pictures still open: they moved with their papers.
  const { id } = paperOf(second, 'portrait');
  expect(
    good<{ pictures: string[] }>(await office(nawaina, reviewer, 'GET', `documents/${id}`)).pictures,
  ).toHaveLength(1);
});

test('AC-10 with another car only the papers of the person are taken over, and an expired one is not', async () => {
  const about = fadi();
  const first = await prepare(nawaina, reviewer, about);
  good(await reject(nawaina, reviewer, first));
  await nawaina.query(
    `update documents set printed_date = current_date - 3 where application_id = $1 and kind = 'drivingLicence'`,
    [first.id],
  );
  const second = await openApplication(nawaina, reviewer, { ...about, car: fadi().car });
  const states = Object.fromEntries(second.papers.map(({ kind, state }) => [kind, state]));
  expect(states).toMatchObject({
    ...{ portrait: 'accepted', identityCard: 'accepted', drivingLicence: 'missing' },
    ...{ carPapers: 'missing', insurance: 'missing', ownerConsent: 'missing' },
  });
});

test('AC-12 a changed plate erases the papers of the car, and a changed name does not', async () => {
  const opened = await openApplication(nawaina, reviewer);
  const accepted = await acceptPapers(nawaina, reviewer, opened);
  const { firstName, lastName, car } = opened.about;
  const correct = async (body: object) => {
    const { version } = await readApplication(nawaina, reviewer, opened.id);
    return good<typeof accepted>(
      await office(nawaina, reviewer, 'PUT', `applications/${opened.id}`, {
        ...{ version, firstName, lastName, car },
        ...body,
      }),
    );
  };
  // The same plate, written in another way, is the same plate.
  const arabic = car.plate.replace(/\d/g, (digit) => String.fromCharCode(0x660 + Number(digit)));
  const same = await correct({ firstName: 'فؤاد', car: { ...car, plate: ` ${arabic} ` } });
  expect(paperOf(same, 'carPapers').state).toBe('accepted');
  const other = await correct({ car: { ...car, plate: fadi().car.plate } });
  for (const kind of ['carPapers', 'carPhotos', 'insurance', 'ownerConsent', 'ownerIdentityCard'] as const) {
    expect(paperOf(other, kind).state, kind).toBe('missing');
  }
  expect(paperOf(other, 'identityCard').state).toBe('accepted');
  const [{ count } = { count: 0 }] = await nawaina.query<{ count: number }>(
    `select count(*)::int as count from document_pictures p join documents d on d.id = p.document_id
     where d.application_id = $1`,
    [opened.id],
  );
  // The portrait and both sides of identity card and licence.
  expect(count).toBe(5);
  await restart();
});
