// S-016, AC-3 to AC-5 and AC-13: pictures of papers, who opens them, and how they lie in the database.
import type { TestEnvironment } from '@nawaina/test-environment';
import {
  acceptPapers,
  BLUE,
  decide,
  fadi,
  good,
  linesOf,
  office,
  openApplication,
  paperOf,
  photograph,
  RED,
  sendPicture,
  step,
  WEBP,
  withPlace,
} from '@nawaina/test-environment/captains';
import { type Staff, send } from '@nawaina/test-environment/staff';
import { afterAll, beforeAll, expect, test } from 'vitest';
import { startOffice, withoutLine } from './world.ts';

let nawaina: TestEnvironment;
let reviewer: Staff;
beforeAll(async () => {
  ({ nawaina, reviewer } = await startOffice());
});
afterAll(() => nawaina?.close());

type Opened = { pictures: string[]; kind: string; version: number };
const openPaper = (id: string | null) => office(nawaina, reviewer, 'GET', `documents/${id}`);

test('AC-3 a paper that is opened leaves a line first, with who and when', async () => {
  const { id } = await openApplication(nawaina, reviewer);
  const paper = paperOf(await photograph(nawaina, reviewer, id, 'identityCard', BLUE), 'identityCard');
  const began = Date.now();
  const answer = await send(nawaina, 'GET', `admin/documents/${paper.id}`, { cookie: reviewer.cookie });
  // No browser and nothing on the way keeps a copy.
  expect(answer.headers.get('Cache-Control')).toBe('no-store');
  expect((await answer.json()) as Opened).toMatchObject({ kind: 'identityCard', pictures: [BLUE, BLUE] });
  const [line] = await nawaina.query<{ action: string; staff_id: string; happened_at: Date; new: unknown }>(
    'select * from audit_log order by id desc limit 1',
  );
  expect(line).toMatchObject({ action: 'document_opened', staff_id: reviewer.id });
  expect(line?.new).toMatchObject({ kind: 'identityCard' });
  expect(line?.happened_at.getTime()).toBeGreaterThan(began - 2_000);

  const again = await withoutLine(nawaina, 'document_opened');
  try {
    const refused = await openPaper(paper.id);
    expect(refused.status).toBe(500);
    expect(JSON.stringify(refused.body)).not.toContain(BLUE.slice(-40));
  } finally {
    await again();
  }
  expect((await openPaper(paper.id)).status).toBe(200);
});

test('AC-4 the rows alone show no picture, and one that was moved to another row does not open', async () => {
  const { id } = await openApplication(nawaina, reviewer);
  const insurance = paperOf(await photograph(nawaina, reviewer, id, 'insurance', RED), 'insurance');
  const consent = paperOf(await photograph(nawaina, reviewer, id, 'ownerConsent', BLUE), 'ownerConsent');
  const rows = await nawaina.query<{ picture: Buffer }>('select picture from document_pictures');
  expect(rows.length).toBeGreaterThan(1);
  for (const { picture } of rows) {
    expect(picture.subarray(0, 3).toString('hex')).not.toBe('ffd8ff');
    expect(picture.includes(Buffer.from('JFIF'))).toBe(false);
    expect(picture.includes(Buffer.from(RED, 'base64').subarray(-40, -2))).toBe(false);
  }
  await nawaina.query(
    `update document_pictures set picture =
       (select picture from document_pictures where document_id = $1) where document_id = $2`,
    [insurance.id, consent.id],
  );
  const moved = await openPaper(consent.id);
  expect(moved.status).toBe(500);
  expect(moved.body.pictures).toBeUndefined();
  expect((await openPaper(insurance.id)).status).toBe(200);
});

test('AC-4 the place inside a picture is not kept', async () => {
  const { id } = await openApplication(nawaina, reviewer);
  const words = 'GPSLatitude 36.5863';
  const now = await photograph(nawaina, reviewer, id, 'insurance', withPlace(RED, words));
  const { pictures } = good<Opened>(await openPaper(paperOf(now, 'insurance').id));
  const [picture = ''] = pictures;
  expect(Buffer.from(picture, 'base64').includes(Buffer.from('GPS'))).toBe(false);
  expect(Buffer.from(picture, 'base64').includes(Buffer.from('Exif'))).toBe(false);
  // What is left is still the same picture.
  expect(picture).toBe(RED);
  const webp = await photograph(nawaina, reviewer, id, 'ownerConsent', WEBP);
  expect(good<Opened>(await openPaper(paperOf(webp, 'ownerConsent').id)).pictures).toEqual([WEBP]);
});

test('AC-4 what only calls itself a picture, and what is too large, is refused', async () => {
  const { id } = await openApplication(nawaina, reviewer);
  const base64 = (words: string | Buffer) => Buffer.from(words as string).toString('base64');
  const jpeg = Buffer.from(RED, 'base64');
  const wide = Buffer.from(jpeg);
  // The width stands behind the height in the head of a JPEG.
  wide.writeUInt16BE(5_000, wide.indexOf(Buffer.from([0xff, 0xc0])) + 7);
  const refused: [string, string, string][] = [
    ['a text', base64('This is a letter and no picture.'), 'picture_unreadable'],
    [
      'a text that begins like a picture',
      base64(Buffer.concat([jpeg.subarray(0, 3), Buffer.from('<script>')])),
      'picture_unreadable',
    ],
    ['half a picture', base64(jpeg.subarray(0, 120)), 'picture_unreadable'],
    ['a page', base64('<svg xmlns="http://www.w3.org/2000/svg"/>'), 'picture_unreadable'],
    ['one that is too wide', base64(wide), 'picture_too_large'],
    ['one of 601 KB', base64(Buffer.concat([jpeg, Buffer.alloc(601 * 1024)])), 'picture_too_large'],
    ['one of 5 MB', base64(Buffer.alloc(5 * 1024 * 1024)), 'picture_too_large'],
  ];
  for (const [what, picture, code] of refused) {
    const { body } = await sendPicture(nawaina, reviewer, id, 'insurance', { picture });
    expect(body.code, what).toBe(code);
  }
  // Only the parts that the paper has, only papers that this car needs.
  expect((await sendPicture(nawaina, reviewer, id, 'insurance', { part: 2 })).status).toBe(400);
  expect((await sendPicture(nawaina, reviewer, id, 'transportPermit')).status).toBe(409);
  const [{ count } = { count: 9 }] = await nawaina.query<{ count: number }>(
    `select count(*)::int as count from document_pictures p join documents d on d.id = p.document_id
     where d.application_id = $1`,
    [id],
  );
  expect(count).toBe(0);
});

test('AC-5 no picture of a criminal record without a signed consent, whoever tries', async () => {
  const { id } = await openApplication(nawaina, reviewer);
  expect((await sendPicture(nawaina, reviewer, id, 'criminalRecord')).status).toBe(409);
  const [row] = await nawaina.query<{ id: string }>(
    `select id from documents where application_id = $1 and kind = 'criminalRecord'`,
    [id],
  );
  const insert = () =>
    nawaina.query(`insert into document_pictures (document_id, part, picture) values ($1, 1, $2)`, [
      row?.id,
      Buffer.alloc(200),
    ]);
  await expect(insert()).rejects.toThrow('transition_refused');
  await photograph(nawaina, reviewer, id, 'signedConsent');
  const consents = await nawaina.query(
    'select which, how from consents where application_id = $1 order by id',
    [id],
  );
  expect(consents).toEqual([
    { which: 'joining', how: 'office' },
    { which: 'criminalRecord', how: 'paper' },
  ]);
  const now = await photograph(nawaina, reviewer, id, 'criminalRecord');
  expect(paperOf(now, 'criminalRecord').state).toBe('sent');
});

test('AC-13 whoever looked at the old picture cannot accept the new one', async () => {
  const { id } = await openApplication(nawaina, reviewer);
  const seen = paperOf(await photograph(nawaina, reviewer, id, 'ownerConsent', RED), 'ownerConsent');
  good(await decide(nawaina, reviewer, seen, { reason: 'الصورة غير واضحة' }));
  const now = await photograph(nawaina, reviewer, id, 'ownerConsent', BLUE);
  const refused = await decide(nawaina, reviewer, seen, { date: null });
  expect(refused).toMatchObject({ status: 409, body: { code: 'application_changed' } });
  const fresh = paperOf(now, 'ownerConsent');
  expect(fresh).toMatchObject({ state: 'sent', reason: null });
  expect(fresh.version).toBeGreaterThan(seen.version ?? 0);
  good(await decide(nawaina, reviewer, fresh, { date: null }));
});

test('a paper under review is not replaced, and an accepted one can be sent back or get another date', async () => {
  const { id } = await openApplication(nawaina, reviewer);
  await photograph(nawaina, reviewer, id, 'ownerConsent');
  expect((await sendPicture(nawaina, reviewer, id, 'ownerConsent')).status).toBe(409);
  const now = await acceptPapers(nawaina, reviewer, await openOne(id), ['insurance']);
  const accepted = paperOf(now, 'insurance');
  const corrected = good<typeof now>(await decide(nawaina, reviewer, accepted, { date: '2099-01-02' }));
  expect(paperOf(corrected, 'insurance')).toMatchObject({ state: 'accepted', date: '2099-01-02' });
  const back = good<typeof now>(
    await decide(nawaina, reviewer, paperOf(corrected, 'insurance'), { reason: 'الاسم لا يطابق الهوية' }),
  );
  expect(paperOf(back, 'insurance')).toMatchObject({ state: 'sentBack', reason: 'الاسم لا يطابق الهوية' });
});
const openOne = async (id: string) =>
  good<never>(await office(nawaina, reviewer, 'GET', `applications/${id}`));

test('a correction, and what was done, are in the log by ID and without a name', async () => {
  const opened = await openApplication(nawaina, reviewer, fadi());
  const { firstName, lastName, car, number } = opened.about;
  good(await step(nawaina, reviewer, opened.id, 'number'));
  const { version } = await openOne(opened.id);
  good(
    await office(nawaina, reviewer, 'PUT', `applications/${opened.id}`, {
      ...{ version, firstName: 'فؤاد', lastName, car },
    }),
  );
  const lines = (await linesOf(nawaina)).filter(({ subject }) => subject === opened.id);
  expect(lines.map(({ action }) => action)).toEqual([
    ...['application_corrected', 'applicant_number_shown', 'application_opened'],
  ]);
  const all = JSON.stringify(lines);
  for (const word of [firstName, 'فؤاد', lastName, number, car.plate]) expect(all).not.toContain(word);
});
