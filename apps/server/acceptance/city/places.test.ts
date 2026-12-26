// S-010, AC-3 to AC-6 and AC-9 at the server: which places there are, and who says so.
import { connect } from 'node:net';
import { emptyCity, importPlaces, type Place } from '@nawaina/test-environment/city';
import { openAccount, send } from '@nawaina/test-environment/staff';
import { afterAll, beforeAll, beforeEach, expect, test } from 'vitest';
import { startWorld, type World } from './world.ts';

let world: World;
beforeAll(async () => {
  world = await startWorld();
});
afterAll(() => world?.close());

const place = (number: number, name: string, type = 'unknown'): Place => ({
  osmId: `node/${number}`,
  name,
  type,
  longitude: 37.04 + number / 1000,
  latitude: 36.58,
});
const LIST = [
  place(1, 'المشفى الأول', 'hospital'),
  place(2, 'سوق التجربة', 'market'),
  place(3, 'دوار التجربة'),
];
beforeEach(async () => {
  await emptyCity(world.nawaina);
  await importPlaces(world.nawaina, LIST);
});

type Landmark = {
  id: string;
  name: string;
  nicknames: string[];
  type: string;
  state: 'to_review' | 'shown' | 'hidden';
  longitude: number;
  latitude: number;
};
const all = async () => {
  const answer = await send(world.nawaina, 'GET', 'admin/landmarks', { cookie: world.owner.cookie });
  expect(answer.status).toBe(200);
  return ((await answer.json()) as { landmarks: Landmark[] }).landmarks;
};
const one = async (name: string) => {
  const found = (await all()).find((landmark) => landmark.name === name);
  if (!found) throw new Error(`no place ${name}`);
  return found;
};
/** The answer of the owner to one place. */
const say = async (name: string, answer: Partial<Landmark>, cookie = world.owner.cookie, key?: string) => {
  const { id, nicknames, type } = await one(name);
  const body = { name, nicknames, type, state: 'shown', ...answer };
  return send(world.nawaina, 'PUT', `admin/landmarks/${id}`, { cookie, body, ...(key && { key }) });
};
const publicNames = async () => {
  const answer = await fetch(`${world.nawaina.apiUrl}/v1/landmarks`);
  expect(answer.status).toBe(200);
  return ((await answer.json()) as { landmarks: Landmark[] }).landmarks.map(({ name }) => name);
};
const cityLines = async () => {
  const log = await send(world.nawaina, 'GET', 'admin/log?kind=city', { cookie: world.owner.cookie });
  expect(log.status).toBe(200);
  return ((await log.json()) as { lines: Record<string, unknown>[] }).lines;
};

test('AC-3 each answer is saved at once and alone', async () => {
  expect((await say('المشفى الأول', {})).status).toBe(200);
  expect((await all()).map(({ name, state }) => [name, state])).toEqual([
    ['المشفى الأول', 'shown'],
    ['سوق التجربة', 'to_review'],
    ['دوار التجربة', 'to_review'],
  ]);
  expect((await say('سوق التجربة', { name: 'السوق الكبير', nicknames: ['البازار', 'السوق'] })).status).toBe(
    200,
  );
  expect((await say('دوار التجربة', { state: 'hidden' })).status).toBe(200);
  expect((await all()).map(({ name, nicknames, state }) => [name, nicknames, state])).toEqual([
    ['المشفى الأول', [], 'shown'],
    ['السوق الكبير', ['البازار', 'السوق'], 'shown'],
    ['دوار التجربة', [], 'hidden'],
  ]);
});

test('AC-4 a new place is there at once, and every answer is in the log with old and new', async () => {
  const body = { name: 'مكان جديد', type: 'school', nicknames: [], longitude: 37.0451, latitude: 36.5871 };
  const key = crypto.randomUUID();
  const added = await Promise.all(
    [1, 2, 3].map(() =>
      send(world.nawaina, 'POST', 'admin/landmarks', { cookie: world.owner.cookie, body, key }),
    ),
  );
  // INV-11: the same request again is the same place.
  expect(added.map(({ status }) => status)).toEqual([201, 201, 201]);
  expect(await one('مكان جديد')).toMatchObject({ ...body, state: 'shown' });
  expect((await all()).filter(({ name }) => name === 'مكان جديد')).toHaveLength(1);

  await say('سوق التجربة', { name: 'السوق الكبير' });
  await say('المشفى الأول', { state: 'hidden' });
  const lines = await cityLines();
  expect(lines.slice(0, 3)).toMatchObject([
    { action: 'landmark_hidden', oldText: 'المشفى الأول' },
    { action: 'landmark_renamed', oldText: 'سوق التجربة', newText: 'السوق الكبير' },
    { action: 'landmark_added', newText: 'مكان جديد' },
  ]);
  for (const line of lines.slice(0, 3)) expect(line).toMatchObject({ who: { id: world.owner.id } });
  // Everything that changed is in the line itself, not only the names.
  const [stored] = await world.nawaina.query<{ old: object; new: object }>(
    `select old, new from audit_log where action = 'landmark_hidden' order by id desc limit 1`,
  );
  expect(stored).toMatchObject({ old: { state: 'to_review' }, new: { state: 'hidden' } });
});

test('AC-5 only approved places are given out, and an unchanged list costs fewer than 500 bytes', async () => {
  expect(await publicNames()).toEqual([]);
  await say('المشفى الأول', { nicknames: ['الوطني'] });
  await say('دوار التجربة', { state: 'hidden' });
  expect(await publicNames()).toEqual(['المشفى الأول']);

  const first = await fetch(`${world.nawaina.apiUrl}/v1/landmarks`);
  const tag = first.headers.get('ETag');
  expect(tag).toBeTruthy();
  const { hostname, port } = new URL(world.nawaina.apiUrl);
  /** Every byte that comes back, as a phone receives it. */
  const received = () =>
    new Promise<string>((done, fail) => {
      let bytes = '';
      const socket = connect(Number(port), hostname, () =>
        socket.write(
          `GET /v1/landmarks HTTP/1.1\r\nHost: nawaina\r\nIf-None-Match: ${tag}\r\nConnection: close\r\n\r\n`,
        ),
      );
      socket.setEncoding('latin1');
      socket.on('data', (data) => (bytes += data)).on('end', () => done(bytes));
      socket.on('error', fail);
    });
  const unchanged = await received();
  expect(unchanged).toMatch(/^HTTP\/1\.1 304 /);
  expect(unchanged.length).toBeLessThan(500);

  await say('سوق التجربة', {});
  expect(await received()).toMatch(/^HTTP\/1\.1 200 /);
});

test('AC-6 a newer extract changes no answer, and brings its new places for review', async () => {
  await say('المشفى الأول', { name: 'مشفى الحكمة', nicknames: ['الحكمة'] });
  await say('سوق التجربة', {});
  await say('دوار التجربة', { state: 'hidden' });
  const answered = await all();
  // The first one has another name there and moved, the second is gone, the third is still there.
  const moved = { ...place(1, 'اسم آخر من الخريطة', 'school'), longitude: 37.09 };
  await importPlaces(world.nawaina, [moved, place(3, 'دوار التجربة'), place(4, 'مكان من مستخرج أحدث')]);
  const after = await all();
  expect(after.filter(({ id }) => answered.some((before) => before.id === id))).toEqual(answered);
  expect(after.filter(({ state }) => state === 'to_review').map(({ name }) => name)).toEqual([
    'مكان من مستخرج أحدث',
  ]);
  expect(await publicNames()).toEqual(['مشفى الحكمة', 'سوق التجربة']);
});

test('AC-6 the same extract again changes nothing', async () => {
  const before = await world.nawaina.query('select * from landmarks order by id');
  await importPlaces(world.nawaina, LIST);
  expect(await world.nawaina.query('select * from landmarks order by id')).toEqual(before);
});

test.each([
  ['an empty name', { name: '  ' }],
  ['a name that is too long', { name: 'م'.repeat(200) }],
  ['a type that does not exist', { type: 'castle_in_the_air' }],
  ['back to the review', { state: 'to_review' as const }],
])('AC-3 %s is refused, and nothing changes', async (_, wrong) => {
  const before = await all();
  const answer = await say('المشفى الأول', wrong);
  expect(answer.status).toBe(400);
  expect(await answer.json()).toMatchObject({ code: 'validation_failed' });
  expect(await all()).toEqual(before);
});

test('AC-9 without the permission nobody opens or changes the places, and the log says who tried', async () => {
  const support = await openAccount(world.nawaina, 'support', 'ريم المجرّبة');
  const before = await all();
  const [first] = before;
  const { cookie } = support;
  const body = { name: 'مكان', type: 'market', nicknames: [], longitude: 37.04, latitude: 36.58 };
  const { longitude: _, latitude: __, ...answer } = body;
  for (const refused of [
    await send(world.nawaina, 'GET', 'admin/landmarks', { cookie }),
    await send(world.nawaina, 'POST', 'admin/landmarks', { cookie, body }),
    await send(world.nawaina, 'PUT', `admin/landmarks/${first?.id}`, {
      cookie,
      body: { ...answer, state: 'hidden' },
    }),
  ]) {
    expect(refused.status).toBe(403);
    expect(await refused.json()).toMatchObject({ code: 'not_allowed' });
  }
  expect((await send(world.nawaina, 'GET', 'admin/landmarks')).status).toBe(401);
  expect(await all()).toEqual(before);
  const tried = await world.nawaina.query(
    `select from audit_log where staff_id = $1 and action = 'refused'`,
    [support.id],
  );
  expect(tried).toHaveLength(3);
});
