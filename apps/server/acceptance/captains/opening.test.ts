// S-016, AC-1 and AC-2: who may open an application, for whom, and which papers it asks for.
import { randomUUID } from 'node:crypto';
import type { TestEnvironment } from '@nawaina/test-environment';
import {
  codeOf,
  fadi,
  good,
  linesOf,
  office,
  openApplication,
  paperOf,
  photograph,
  readApplication,
  reject,
} from '@nawaina/test-environment/captains';
import { newCaptain, wrong } from '@nawaina/test-environment/phones';
import { openAccount, type Role, type Staff } from '@nawaina/test-environment/staff';
import { afterAll, beforeAll, expect, test } from 'vitest';
import { startOffice } from './world.ts';

let nawaina: TestEnvironment;
let reviewer: Staff;
beforeAll(async () => {
  ({ nawaina, reviewer } = await startOffice());
});
afterAll(() => nawaina?.close());

const kindsOf = ({ papers }: { papers: { kind: string }[] }) => papers.map(({ kind }) => kind).sort();
const ALWAYS = [
  ...['portrait', 'criminalRecord', 'identityCard', 'drivingLicence', 'carPapers', 'carPhotos', 'insurance'],
];

test('AC-1 a yellow taxi of another owner needs 9 papers, a private car of one’s own 8 with the permit', async () => {
  const taxi = await openApplication(nawaina, reviewer);
  expect(taxi.papers).toHaveLength(9);
  expect(kindsOf(taxi)).toEqual([...ALWAYS, 'ownerConsent', 'ownerIdentityCard'].sort());
  expect(taxi).toMatchObject({ state: 'sent', firstName: 'فادي', number: expect.stringMatching(/^J-\d+$/) });
  // The whole number is shown only when somebody asks for it.
  expect(JSON.stringify(taxi.hiddenNumber)).not.toContain(taxi.about.number.slice(4, -3));

  const own = await openApplication(nawaina, reviewer, fadi({ type: 'private', colour: 'فضي', isOwn: true }));
  expect(own.papers).toHaveLength(8);
  expect(kindsOf(own)).toEqual([...ALWAYS, 'transportPermit'].sort());
});

test('AC-1 it opens only with the code that reached that phone, and with the consent', async () => {
  const about = fadi();
  const code = await codeOf(nawaina, reviewer, about.number);
  const open = (more: object, key?: string) =>
    office(nawaina, reviewer, 'POST', 'applications', { ...about, code, hasConsented: true, ...more }, key);
  expect(await open({ code: wrong(code) })).toMatchObject({ status: 401, body: { code: 'code_wrong' } });
  expect((await open({ hasConsented: false })).status).toBe(400);
  expect((await open({ number: fadi().number })).status).toBe(401);
  const key = randomUUID();
  const first = good<{ id: string }>(await open({}, key));
  // The same request again, because its answer was lost, is the same application.
  expect(good<{ id: string }>(await open({}, key)).id).toBe(first.id);
  const consents = await nawaina.query(
    'select which, how, given_to from consents where application_id = $1',
    [first.id],
  );
  expect(consents).toEqual([{ which: 'joining', how: 'office', given_to: reviewer.id }]);
  // A number has one application at a time.
  expect(
    (await office(nawaina, reviewer, 'POST', 'applications/codes', { number: about.number })).status,
  ).toBe(409);
});

test('AC-1 the number of a captain is refused, before a message is paid for', async () => {
  const { number } = await newCaptain(nawaina);
  const answer = await office(nawaina, reviewer, 'POST', 'applications/codes', { number });
  expect(answer).toMatchObject({ status: 409, body: { code: 'number_taken' } });
});

test('AC-1 a draft of the same number is continued', async () => {
  const about = fadi();
  await nawaina.query(`insert into applications (phone, state) values ($1, 'draft')`, [about.number]);
  const opened = await openApplication(nawaina, reviewer, about);
  const rows = await nawaina.query<{ id: string; state: string }>(
    'select id, state from applications where phone = $1',
    [about.number],
  );
  expect(rows).toEqual([{ id: opened.id, state: 'sent' }]);
});

test('AC-2 without `reviewCaptains` every request for an application or a paper is refused and logged', async () => {
  const application = await openApplication(nawaina, reviewer);
  const { id: paper } = paperOf(
    await photograph(nawaina, reviewer, application.id, 'insurance'),
    'insurance',
  );
  const one = `applications/${application.id}`;
  const requests: [string, string][] = [
    ['GET', 'applications'],
    ['POST', 'applications/codes'],
    ['POST', 'applications'],
    ['GET', one],
    ['PUT', one],
    ...['number', 'interview', 'face', 'car', 'criminal-record', 'activate', 'reject', 'erase'].map(
      (what): [string, string] => ['POST', `${one}/${what}`],
    ),
    ['POST', 'documents'],
    ['GET', `documents/${paper}`],
    ['POST', `documents/${paper}/accept`],
    ['POST', `documents/${paper}/send-back`],
    ['GET', `captains/${randomUUID()}/history`],
  ];
  for (const role of ['support', 'accountant', 'phoneAgent'] as Role[]) {
    const who = await openAccount(nawaina, role, 'ريم');
    for (const [method, path] of requests) {
      const answer = await office(nawaina, who, method, path, method === 'GET' ? undefined : {});
      expect(answer, `${role} ${method} ${path}`).toMatchObject({
        ...{ status: 403, body: { code: 'not_allowed' } },
      });
    }
    const refused = (await linesOf(nawaina, 'access')).filter(
      (line) => line.staff_id === who.id && line.action === 'refused' && line.subject === 'reviewCaptains',
    );
    expect(refused).toHaveLength(requests.length);
    // Whoever may only see them gets the list, and the page of one captain without papers and history.
    const list = await office(nawaina, who, 'GET', 'captains');
    expect(list.status).toBe(role === 'phoneAgent' ? 403 : 200);
  }
});

test('AC-2 the list finds a captain by name, by plate and by the end of the number', async () => {
  const about = { number: '+963944771122', name: 'سامر النجار' };
  await newCaptain(nawaina, about.number, about.name, 'حلب 300471');
  // Nothing here is left to chance: a plate is found by any part of it. This number has 122 in it too, and not at its end.
  await newCaptain(nawaina, '+963941223344', 'أحمد العلي', 'حلب 555666');
  const support = await openAccount(nawaina, 'support', 'ريم');
  type List = { captains: { id: string; name: string; plate: string }[]; total: number };
  const find = async (words: string) =>
    good<List>(await office(nawaina, support, 'GET', `captains?search=${encodeURIComponent(words)}`));
  const [samer] = (await find('النجار')).captains;
  expect(samer?.name).toBe(about.name);
  for (const words of ['122', '0944771122', '٠٩٤٤ ٧٧١ ١٢٢', samer?.plate ?? '-']) {
    expect(
      (await find(words)).captains.map(({ id }) => id),
      words,
    ).toEqual([samer?.id]);
  }
  expect((await find('لا أحد بهذا الاسم')).captains).toEqual([]);
  expect((await find('')).total).toBeGreaterThan(1);
  const page = good(await office(nawaina, support, 'GET', `captains/${samer?.id}`));
  expect(page).toMatchObject({ name: about.name, hiddenNumber: '+963 ••• ••• 122' });
});

test('a rejected or unknown application answers in words and not with a failure', async () => {
  expect((await office(nawaina, reviewer, 'GET', `applications/${randomUUID()}`)).status).toBe(404);
  const rejected = await openApplication(nawaina, reviewer);
  good(await reject(nawaina, reviewer, rejected));
  expect(await readApplication(nawaina, reviewer, rejected.id)).toMatchObject({ state: 'rejected' });
});
