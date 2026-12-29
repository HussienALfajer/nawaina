// S-013, AC-4 and AC-8: what the home page of the customer says before anybody orders, and AC-11: how much a
// ride costs the customer in data.
import { request } from 'node:http';
import { createGunzip } from 'node:zlib';
import {
  approveArea,
  approveTariff,
  BORDER,
  periods,
  RATES,
  SERVICE_AREA,
} from '@nawaina/test-environment/city';
import { ask, changeSetting } from '@nawaina/test-environment/phones';
import {
  accept,
  around,
  HERE,
  listen,
  newCaptain,
  newCustomer,
  north,
  orderNow,
  rideIn,
  rideOf,
  ring,
  sendPosition,
  sleep,
  THERE,
  until,
  works,
} from '@nawaina/test-environment/rides';
import { afterAll, beforeAll, expect, test } from 'vitest';
import { type Rides, startRides } from '../rides/world.ts';

let world: Rides;
beforeAll(async () => {
  world = await startRides();
});
afterAll(() => world?.close());

const home = async () => (await ask(world.nawaina, 'GET', 'home')).body;
const say = (name: string, value: unknown) =>
  world.nawaina.query(
    `insert into setting_changes (name, value, made_by, reason) values ($1, $2::jsonb, gen_random_uuid(), 'a test')`,
    [name, JSON.stringify(value)],
  );

test('AC-4, AC-8 without news the home page has none, and what the owner sets is there at once', async () => {
  expect(await home()).toMatchObject({
    ...{ supportPhone: null, announcement: null, ordersPaused: null, pricesRiseAt: null },
    ...{ resendOrderMinutes: 2 },
  });
  const until = new Date(Date.now() + 3_600_000).toISOString();
  await say('announcement', { text: 'الطريق إلى مارع مغلق اليوم.', until });
  await say('ordersPaused', { reason: 'storm' });
  await say('supportPhone', '+963944000999');
  await changeSetting(world.nawaina, 'resendOrderMinutes', 3);
  expect(await home()).toMatchObject({
    announcement: { text: 'الطريق إلى مارع مغلق اليوم.' },
    ordersPaused: { reason: 'storm' },
    ...{ supportPhone: '+963944000999', resendOrderMinutes: 3 },
  });
  // It says itself until when, and is gone then.
  await say('announcement', { text: 'قديم', until: new Date(Date.now() - 1_000).toISOString() });
  await say('ordersPaused', null);
  expect(await home()).toMatchObject({ announcement: null, ordersPaused: null });
});

test('S-017 where the office helps a future captain is there once the team has written it', async () => {
  expect(await home()).not.toHaveProperty('office');
  await say('officeAddress', 'شارع مخترع 1');
  expect((await home()).office).toEqual({ address: 'شارع مخترع 1', hours: null });
  await say('officeHours', 'من 9:00 إلى 17:00');
  expect((await home()).office).toEqual({ address: 'شارع مخترع 1', hours: 'من 9:00 إلى 17:00' });
});

test('INV-8 a tariff that rises is announced from its approval, one that only falls is not', async () => {
  const { nawaina, owner } = world;
  const cheaper = { ...RATES, kmInside: RATES.kmInside - 10_00 };
  expect((await approveTariff(nawaina, owner, periods(cheaper), 'midnight')).status).toBe(201);
  expect(await home()).toMatchObject({ pricesRiseAt: null });

  const dearer = { ...RATES, minute: RATES.minute + 1_00 };
  const approved = (await (await approveTariff(nawaina, owner, periods(dearer), 'sunday')).json()) as {
    tariff: { startsAt: string };
  };
  expect(await home()).toMatchObject({ pricesRiseAt: approved.tariff.startsAt });
});

test('INV-8 a border that makes a km dearer is announced, one that makes it cheaper is not', async () => {
  const { nawaina, owner } = world;
  // Before the tariff that the test above has announced.
  const announced = (await home()).pricesRiseAt;
  await nawaina.query(`set session_replication_role = replica;
    delete from tariffs where starts_at > now(); reset session_replication_role`);
  expect(announced).not.toBeNull();
  expect(await home()).toMatchObject({ pricesRiseAt: null });
  // A km outside costs more, so a border that ends earlier in the east is dearer.
  const east = Math.max(...BORDER.map(({ longitude }) => longitude));
  const endingAt = (longitude: number) =>
    BORDER.map((corner) => (corner.longitude === east ? { ...corner, longitude } : corner));
  const [larger, smaller] = [endingAt(37.08), endingAt(37.05)];
  expect((await approveArea(nawaina, owner, 'cityBorder', larger, 'midnight')).status).toBe(201);
  expect(await home()).toMatchObject({ pricesRiseAt: null });
  const approved = await approveArea(nawaina, owner, 'cityBorder', smaller, 'sunday');
  expect(approved.status).toBe(201);
  const { area } = (await approved.json()) as { area: { startsAt: string } };
  expect(await home()).toMatchObject({ pricesRiseAt: area.startsAt });
});

test('AC-4, AC-5 the app learns where rides may begin and how many captains are asked', async () => {
  expect(await home()).toMatchObject({ captainsPerRound: 3, serviceArea: SERVICE_AREA });
  await changeSetting(world.nawaina, 'captainsPerRound', 5);
  expect(await home()).toMatchObject({ captainsPerRound: 5 });
  await changeSetting(world.nawaina, 'captainsPerRound', 3);
});

test('AC-3 a street has the name that the map has for it, and only a customer may ask', async () => {
  const { nawaina } = world;
  const customer = await newCustomer(nawaina);
  const named = { longitude: 37.05261, latitude: 36.58611 };
  const answer = await ask(nawaina, 'POST', 'street', { token: customer.token, body: named });
  expect(answer).toMatchObject({ status: 200, body: { name: 'شارع الهدف' } });
  // In a field, far from every road.
  const field = { longitude: 37.1, latitude: 36.52 };
  expect((await ask(nawaina, 'POST', 'street', { token: customer.token, body: field })).body).toEqual({
    name: null,
  });
  expect((await ask(nawaina, 'POST', 'street', { body: named })).status).toBe(401);
});

test('AC-11 fifteen minutes of a ride with a place every 3 seconds stay far below 300 KB', async () => {
  const { nawaina } = world;
  const customer = await newCustomer(nawaina);
  const captain = await newCaptain(nawaina);
  await works(nawaina, captain, around(0));
  let bytes = 0;
  let text = '';
  const line = request(`${nawaina.apiUrl}/v1/live`, {
    headers: { Authorization: `Bearer ${customer.token}`, 'Accept-Encoding': 'gzip' },
  });
  line.once('response', (answer) => {
    answer.on('data', (part: Buffer) => {
      bytes += part.length;
    });
    const open = answer.headers['content-encoding'] === 'gzip' ? answer.pipe(createGunzip()) : answer;
    open.on('data', (part: Buffer) => {
      text += part;
    });
    open.on('error', () => {});
  });
  line.on('error', () => {}).end();
  await orderNow(nawaina, customer);
  await accept(nawaina, captain, (await ring(nawaina, captain)).id);

  const states = () => text.split('event: state').length - 1;
  const [bytesBefore, statesBefore] = [bytes, states()];
  const places = 30;
  for (let index = 0; index < places; index += 1) {
    const share = index / places;
    const place = {
      longitude: around(0).longitude + (HERE.longitude - around(0).longitude) * share,
      latitude: around(0).latitude + (HERE.latitude - around(0).latitude) * share,
    };
    await sendPosition(nawaina, captain, place);
    // Each arrives on its own, or this would measure one message.
    await until('the next place', async () => states() > statesBefore + index);
    await sleep(20);
  }
  line.destroy();
  const inFifteenMinutes = ((bytes - bytesBefore) / places) * (15 * 20) + bytesBefore;
  console.log(`Fifteen minutes of a ride: ${Math.round(inFifteenMinutes / 1_000)} KB`);
  expect(inFifteenMinutes).toBeLessThan(150_000);
});

test('AC-5 while the captain comes, the customer gets their way for the map', async () => {
  const { nawaina } = world;
  const customer = await newCustomer(nawaina);
  const captain = await newCaptain(nawaina, { name: 'سامر الأحمد' });
  await works(nawaina, captain, around(3));
  const ride = await orderNow(nawaina, customer);
  await accept(nawaina, captain, (await ring(nawaina, captain)).id);
  const line = await until('the way of the captain', async () => {
    await sendPosition(nawaina, captain, around(3));
    const { captain: comes } = (await ask(nawaina, 'GET', `rides/${ride.id}`, { token: customer.token }))
      .body as { captain: { line: { longitude: number; latitude: number }[] | null } };
    return comes.line;
  });
  expect(line.length).toBeGreaterThan(1);
  expect(line.at(-1)?.latitude).toBeCloseTo(HERE.latitude, 3);
});

test('AC-5 and AC-11 during the ride the way to the destination comes once, and not with every place', async () => {
  const { nawaina } = world;
  const customer = await newCustomer(nawaina);
  const captain = await newCaptain(nawaina);
  const { id } = await rideIn(nawaina, 'in_progress', { customer, captain });
  const way = (ride: unknown) =>
    (ride as { captain: { line?: { longitude: number; latitude: number }[] | null } }).captain.line;

  expect(way((await rideOf(nawaina, customer, id)).body)?.at(-1)?.latitude).toBeCloseTo(THERE.latitude, 3);
  const phone = await listen(nawaina, customer);
  await until('the ride', async () => phone.messages.length > 0);
  expect(way(phone.messages[0]?.data.ride)?.length).toBeGreaterThan(1);
  const before = phone.messages.length;
  await sendPosition(nawaina, captain, north(HERE, 60));
  await until('the next place', async () => phone.messages.length > before);
  expect(way(phone.messages.at(-1)?.data.ride)).toBeUndefined();
  await phone.close();
});
