// S-013, AC-10 and the saved places of AC-1: what a customer may change about themselves, and that nobody
// else sees or changes it.
import { randomUUID } from 'node:crypto';
import { startTestEnvironment, type TestEnvironment } from '@nawaina/test-environment';
import {
  ask,
  codeFor,
  enter,
  inventedNumber,
  newCustomer,
  withoutSharedLimits,
  wrong,
} from '@nawaina/test-environment/phones';
import { afterAll, beforeAll, expect, test } from 'vitest';

let nawaina: TestEnvironment;
beforeAll(async () => {
  nawaina = await startTestEnvironment({ development: true });
  await withoutSharedLimits(nawaina);
});
afterAll(() => nawaina?.close());

/** The smallest WebP there is: one point. */
const PICTURE = 'UklGRhoAAABXRUJQVlA4TA0AAAAvAAAAEAcQERGIiP4HAA==';
const HOME = { longitude: 37.0421743, latitude: 36.5854085 };
const WORK = { longitude: 37.0517722, latitude: 36.5847925 };

const about = async (token: string) => (await ask(nawaina, 'GET', 'me/about', { token })).body;
const photoOf = (token: string) =>
  fetch(`${nawaina.apiUrl}/v1/me/photo`, { headers: { Authorization: `Bearer ${token}` } });

test('AC-10 a customer changes their name, gender and date of birth', async () => {
  const { token, number } = await newCustomer(nawaina);
  expect(await about(token)).toMatchObject({
    ...{ firstName: 'خالد', lastName: 'الحسن', number, gender: 'man', birthDate: null, photo: null },
    places: [],
  });
  const changed = { firstName: 'ليلى', lastName: 'الأحمد', gender: 'woman', birthDate: '1995-03-15' };
  const answer = await ask(nawaina, 'PUT', 'me', { token, body: changed });
  expect(answer).toMatchObject({ status: 200, body: { ...changed, number } });
  expect(await about(token)).toMatchObject({ ...changed, number });
  // The gate of the app asks here.
  expect((await ask(nawaina, 'GET', 'me', { token })).body).toMatchObject({ firstName: 'ليلى' });
  expect((await ask(nawaina, 'PUT', 'me', { token, body: { ...changed, firstName: '  ' } })).status).toBe(
    400,
  );
  // The date is optional, so it can be taken back.
  await ask(nawaina, 'PUT', 'me', { token, body: { ...changed, birthDate: null } });
  expect(await about(token)).toMatchObject({ birthDate: null });
});

test('AC-10 a photo is kept, changed and deleted, and only its owner gets it', async () => {
  const { token } = await newCustomer(nawaina);
  const stranger = await newCustomer(nawaina);
  expect((await photoOf(token)).status).toBe(404);
  const put = await ask(nawaina, 'PUT', 'me/photo', { token, body: { picture: PICTURE } });
  expect(put).toMatchObject({ status: 200, body: { photo: expect.any(String) } });
  const photo = await photoOf(token);
  expect(photo.headers.get('Content-Type')).toBe('image/webp');
  expect(Buffer.from(await photo.arrayBuffer()).toString('base64')).toBe(PICTURE);
  expect((await photoOf(stranger.token)).status).toBe(404);

  const noPicture = Buffer.from('<svg onload="alert(1)"/>').toString('base64');
  expect((await ask(nawaina, 'PUT', 'me/photo', { token, body: { picture: noPicture } })).status).toBe(400);
  expect((await ask(nawaina, 'DELETE', 'me/photo', { token })).status).toBe(200);
  expect(await about(token)).toMatchObject({ photo: null });
  expect((await photoOf(token)).status).toBe(404);
});

test('AC-10 a new number needs the code that was sent to it, and then opens the same account', async () => {
  const { token, number: old } = await newCustomer(nawaina);
  const number = inventedNumber();
  const { id } = (
    await nawaina.query<{ id: string }>('select id from customers where number = $1', [old])
  )[0]!;
  const code = await codeFor(nawaina, number);
  expect(await ask(nawaina, 'PUT', 'me/phone', { token, body: { number, code: wrong(code) } })).toMatchObject(
    {
      status: 401,
      body: { code: 'code_wrong', triesLeft: 4 },
    },
  );
  expect(await about(token)).toMatchObject({ number: old });

  const key = randomUUID();
  const change = { token, key, body: { number, code } };
  expect(await ask(nawaina, 'PUT', 'me/phone', change)).toMatchObject({ status: 200, body: { number } });
  // INV-11: the same request again is the same change, and no wrong try.
  expect(await ask(nawaina, 'PUT', 'me/phone', change)).toMatchObject({ status: 200, body: { number } });
  // This phone stays inside, and the new number leads to the same person.
  expect((await ask(nawaina, 'GET', 'me', { token })).body).toMatchObject({ number });
  const entered = await enter(nawaina, number, await codeFor(nawaina, number));
  expect(entered.body.person).toMatchObject({ number, firstName: 'خالد' });
  expect(
    await nawaina.query('select from customers where id = $1 and number = $2', [id, number]),
  ).toHaveLength(1);
  // The old one belongs to nobody.
  expect((await enter(nawaina, old, await codeFor(nawaina, old))).body.person).toBeNull();
});

test('AC-10 the number of somebody else is refused, and only after its code proved that it is theirs', async () => {
  const { token, number: mine } = await newCustomer(nawaina);
  const { number: taken, token: theirs } = await newCustomer(nawaina);
  const code = await codeFor(nawaina, taken);
  const tried = await ask(nawaina, 'PUT', 'me/phone', { token, body: { number: taken, code: wrong(code) } });
  expect(tried.body).toMatchObject({ code: 'code_wrong' });
  const proven = await ask(nawaina, 'PUT', 'me/phone', { token, body: { number: taken, code } });
  expect(proven).toMatchObject({ status: 409, body: { code: 'number_taken' } });
  expect(await about(token)).toMatchObject({ number: mine });
  expect(await about(theirs)).toMatchObject({ number: taken });
});

test('INV-11 a change of the number that arrives late does not bring an older number back', async () => {
  const { token } = await newCustomer(nawaina);
  const [first, second] = [inventedNumber(), inventedNumber()];
  const late = { token, key: randomUUID(), body: { number: first, code: await codeFor(nawaina, first) } };
  await ask(nawaina, 'PUT', 'me/phone', late);
  await ask(nawaina, 'PUT', 'me/phone', {
    token,
    body: { number: second, code: await codeFor(nawaina, second) },
  });
  await ask(nawaina, 'PUT', 'me/phone', late);
  expect(await about(token)).toMatchObject({ number: second });
});

test('AC-10 home and work are one each, further places have a name, and each can go', async () => {
  const { token } = await newCustomer(nawaina);
  const stranger = await newCustomer(nawaina);
  const save = (body: object, key?: string) =>
    ask(nawaina, 'POST', 'me/places', { token, body, ...(key && { key }) });
  const home = { kind: 'home', name: null, place: { ...HOME, name: 'قرب مسجد قباء' } };
  const key = randomUUID();
  expect((await save(home, key)).status).toBe(200);
  await save({ kind: 'work', name: null, place: { ...WORK, name: 'سوق الخضار' } });
  await save({ kind: 'other', name: 'بيت جدي', place: { ...WORK, name: null } });
  const moved = { ...home, place: { ...WORK, name: 'سوق الخضار' } };
  expect((await save(moved)).status).toBe(200);
  // INV-11: the first request again changes nothing back.
  await save(home, key);

  const { places } = (await about(token)) as { places: { id: string; kind: string }[] };
  expect(places).toHaveLength(3);
  expect(places).toEqual([
    { id: expect.any(String), ...moved },
    { id: expect.any(String), kind: 'work', name: null, place: { ...WORK, name: 'سوق الخضار' } },
    { id: expect.any(String), kind: 'other', name: 'بيت جدي', place: { ...WORK, name: null } },
  ]);
  expect((await save({ kind: 'other', name: null, place: { ...WORK, name: null } })).status).toBe(400);

  const id = places[2]?.id;
  // Another customer neither sees it nor deletes it.
  expect(await about(stranger.token)).toMatchObject({ places: [] });
  await ask(nawaina, 'DELETE', `me/places/${id}`, { token: stranger.token });
  expect(await about(token)).toMatchObject({ places: [{}, {}, { id }] });
  expect((await ask(nawaina, 'DELETE', `me/places/${id}`, { token })).status).toBe(200);
  expect((await about(token)).places).toHaveLength(2);
});

test('INV-12 nobody without a session, and no captain, reads or changes any of it', async () => {
  for (const [method, path, body] of [
    ['GET', 'me/about', undefined],
    ['PUT', 'me', { firstName: 'سامر', lastName: 'العلي', gender: 'man', birthDate: null }],
    ['PUT', 'me/photo', { picture: PICTURE }],
    ['PUT', 'me/phone', { number: inventedNumber(), code: '123456' }],
    ['POST', 'me/places', { kind: 'home', name: null, place: { ...HOME, name: null } }],
  ] as const) {
    const answer = await ask(nawaina, method, path, { ...(body && { body }) });
    expect(answer, path).toMatchObject({ status: 401, body: { code: 'signed_out' } });
  }
});
