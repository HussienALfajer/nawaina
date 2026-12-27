// S-012, AC-8 to AC-12: from the acceptance to the start. Sentences 17 and 18 of what the owner approved.
import { ask } from '@nawaina/test-environment/phones';
import {
  accept,
  act,
  answerOf,
  around,
  type Captain,
  type Customer,
  clearStreets,
  eventsOf,
  good,
  HERE,
  type Json,
  letTimePass,
  listen,
  marksOf,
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
  workOf,
  works,
} from '@nawaina/test-environment/rides';
import { afterAll, beforeAll, beforeEach, expect, test } from 'vitest';
import { type Rides, startRides } from './world.ts';

let world: Rides;
let customer: Customer;
let captain: Captain;
beforeAll(async () => {
  world = await startRides();
  [customer, captain] = await Promise.all([newCustomer(world.nawaina), newCaptain(world.nawaina)]);
});
afterAll(() => world?.close());
beforeEach(() => clearStreets(world.nawaina));

const theRide = async (id: string) => good(await rideOf(world.nawaina, customer, id));
const codeOf = async (id: string) => String((await theRide(id)).code);
/** Four digits that are not these. */
const another = (code: string, by = 1) => String((Number(code) + by) % 10_000).padStart(4, '0');

/** Every key and every text of an answer, however deep. */
function* allOf(value: unknown): Generator<{ key: string; text?: string }> {
  if (typeof value !== 'object' || value === null) return;
  for (const [key, inner] of Object.entries(value)) {
    yield typeof inner === 'string' ? { key, text: inner } : { key };
    yield* allOf(inner);
  }
}

test('AC-8 with the acceptance the customer gets the captain, the car, the arrival and a code of four digits', async () => {
  const { nawaina } = world;
  const far = around(5);
  await works(nawaina, captain, far);
  const { id } = await orderNow(nawaina, customer);
  const offer = await ring(nawaina, captain);
  const way = await world.way(far, HERE);
  // RIDE-15: the captain sees everything before the acceptance.
  expect(offer).toMatchObject({
    price: (await theRide(id)).price,
    payment: 'cash',
    from: HERE,
    to: THERE,
    metresToPickup: expect.any(Number),
    customer: { firstName: 'خالد', rides: 0 },
  });
  expect(Math.abs(Number(offer.metresToPickup) - way.metres)).toBeLessThan(60);
  good(await accept(nawaina, captain, offer.id));

  const ride = await theRide(id);
  expect(ride).toMatchObject({
    state: 'accepted',
    captain: {
      firstName: 'أحمد',
      lastName: 'العلي',
      vehicleType: 'taxi',
      plate: captain.plate,
      hasPhoto: true,
      position: far,
    },
  });
  expect(ride.code).toMatch(/^\d{4}$/);
  const minutes = (ride.captain as Json).minutes as number;
  expect(Math.abs(minutes - way.seconds / 60)).toBeLessThanOrEqual(1);
  const photo = await fetch(`${nawaina.apiUrl}/v1/rides/${id}/captain-photo`, {
    headers: { Authorization: `Bearer ${customer.token}` },
  });
  expect(photo.headers.get('content-type')).toBe('image/webp');
  expect((await photo.arrayBuffer()).byteLength).toBeLessThanOrEqual(200 * 1024);

  // The minutes follow the car.
  const near = around(0);
  good(await sendPosition(nawaina, captain, near));
  expect((await theRide(id)).captain).toMatchObject({ position: near });
  const nearer = Math.ceil((await world.way(near, HERE)).seconds / 60);
  await until(
    'fewer minutes',
    async () => {
      good(await sendPosition(nawaina, captain, near));
      return Math.abs(Number(((await theRide(id)).captain as Json).minutes) - nearer) <= 1;
    },
    25_000,
  );
  expect(nearer).toBeLessThan(minutes - 1);
});

test('AC-8 no answer to a captain contains the code, in any state, and none has a phone number', async () => {
  const { nawaina } = world;
  const answers: unknown[] = [];
  const codes = new Set<string>();
  const live = await listen(nawaina, captain);
  const seen = async (id: string, answer?: { body: unknown }) => {
    if (answer) answers.push(answer.body);
    answers.push((await workOf(nawaina, captain)).body);
    answers.push((await ask(nawaina, 'GET', `captain/rides/${id}`, { token: captain.token })).body);
    answers.push((await ask(nawaina, 'GET', 'captain/rides', { token: captain.token })).body);
    const { code } = await theRide(id);
    if (code) codes.add(String(code));
  };
  const took = async () => {
    await works(nawaina, captain, HERE);
    const { id } = await orderNow(nawaina, customer);
    const offer = await ring(nawaina, captain);
    answers.push(offer);
    await seen(id);
    await seen(id, await accept(nawaina, captain, offer.id));
    return id;
  };
  // One ride to its end, with wrong codes on the way, and one that a wrong code starts offline.
  const first = await took();
  await seen(first, await act(nawaina, captain, first, 'arrive'));
  const code = await codeOf(first);
  for (let time = 1; time <= 5; time += 1) {
    await seen(first, await act(nawaina, captain, first, 'start', { code: another(code, time) }));
  }
  await until('the start with the new code', async () => {
    const answer = await act(nawaina, captain, first, 'start', { code: await codeOf(first) });
    await seen(first, answer);
    return answer.status === 200;
  });
  await seen(first, await act(nawaina, captain, first, 'finish', { place: THERE, received: 200_00 }));
  expect((await theRide(first)).state).toBe('completed');

  const second = await took();
  await seen(second, await act(nawaina, captain, second, 'arrive'));
  await letTimePass(nawaina, second, 600);
  const wrong = another(await codeOf(second));
  await seen(second, await act(nawaina, captain, second, 'start', { code: wrong, ago: 300 }));
  await seen(second, await act(nawaina, captain, second, 'stop', { reason: 'car_broken' }));
  await live.close();
  answers.push(...live.messages.map(({ data }) => data));

  expect(codes.size).toBeGreaterThanOrEqual(3);
  expect(live.messages.length).toBeGreaterThan(5);
  const text = JSON.stringify(answers);
  expect(text).toContain('خالد');
  expect(text).not.toContain('الحسن');
  expect(text).not.toContain(customer.number);
  expect(text).not.toMatch(/\+\d{6}/);
  for (const answer of answers) {
    // The code of a refusal is a word, and never four digits.
    for (const { key, text: value } of allOf(answer)) {
      expect(key).not.toMatch(/startCode/i);
      if (key === 'code') expect(value).toMatch(/^[a-z_]+$/);
      if (value) expect(codes.has(value), `${key}: ${value}`).toBe(false);
    }
  }
  // The number of rides that ended well.
  const { id } = await orderNow(nawaina, customer);
  await works(nawaina, captain, HERE);
  expect(await ring(nawaina, captain)).toMatchObject({ customer: { firstName: 'خالد', rides: 1 } });
  expect(id).toBeTruthy();
});

test('AC-9 «وصلت» is refused from 400 m away, accepted from 100 m, and marked when the place is unknown', async () => {
  const { nawaina } = world;
  const { id } = await rideIn(nawaina, 'accepted', { customer, captain });
  const from = (metres: number, accuracy: number | null) =>
    act(nawaina, captain, id, 'arrive', { place: north(HERE, metres), accuracy });
  expect(await from(400, 8)).toMatchObject({ status: 409, body: { code: 'too_far' } });
  expect((await theRide(id)).state).toBe('accepted');
  expect((await from(100, 8)).status).toBe(200);
  expect((await theRide(id)).state).toBe('arrived');
  expect(await marksOf(nawaina, id)).toEqual([]);

  await clearStreets(nawaina);
  const other = await rideIn(nawaina, 'accepted', { customer, captain });
  const place = north(HERE, 400);
  const unsure = await act(nawaina, captain, other.id, 'arrive', { place, accuracy: 300 });
  expect(unsure.status).toBe(200);
  expect((await theRide(other.id)).state).toBe('arrived');
  expect(await marksOf(nawaina, other.id)).toHaveLength(1);

  // The end at the destination follows the same rule.
  const { code } = await theRide(other.id);
  good(await act(nawaina, captain, other.id, 'start', { code }));
  const early = await act(nawaina, captain, other.id, 'finish', {
    place: north(THERE, 400),
    received: 100_00,
  });
  expect(early).toMatchObject({ status: 409, body: { code: 'too_far' } });
  expect((await theRide(other.id)).state).toBe('in_progress');
});

for (const atOnce of [false, true]) {
  test(`AC-10 after five wrong codes${atOnce ? ', 50 at once,' : ''} the customer has a new one and the old one is dead`, async () => {
    const { nawaina } = world;
    const { id } = await rideIn(nawaina, 'arrived', { customer, captain });
    const old = await codeOf(id);
    const start = (code: string) => act(nawaina, captain, id, 'start', { code });
    if (atOnce) {
      const answers = await Promise.all(
        Array.from({ length: 50 }, (_, index) => start(another(old, index + 1))),
      );
      const codes = answers.map(({ body }) => String(body.code)).sort();
      expect(codes.filter((one) => one === 'code_wrong')).toHaveLength(4);
      expect(codes.filter((one) => one === 'too_many_tries')).toHaveLength(46);
    } else {
      for (let left = 4; left >= 1; left -= 1) {
        const answer = await start(another(old, left));
        expect(answer).toMatchObject({ status: 401, body: { code: 'code_wrong', triesLeft: left } });
      }
      expect(await codeOf(id)).toBe(old);
      expect(await start(another(old, 9))).toMatchObject({ status: 429, body: { code: 'too_many_tries' } });
    }
    const fresh = await codeOf(id);
    expect(fresh).toMatch(/^\d{4}$/);
    expect(fresh).not.toBe(old);
    await until('a new look at codes', async () => (await start(old)).body.code === 'code_wrong');
    expect((await theRide(id)).state).toBe('arrived');
    expect(await codeOf(id)).toBe(fresh);
    expect((await start(fresh)).status).toBe(200);
    expect((await theRide(id)).state).toBe('in_progress');
  });
}

test('AC-10 the same wrong try that arrives again costs nothing', async () => {
  const { nawaina } = world;
  const { id } = await rideIn(nawaina, 'arrived', { customer, captain });
  const old = await codeOf(id);
  const now = new Date().toISOString();
  const body = { place: HERE, accuracy: 8, happenedAt: now, sentAt: now, code: another(old) };
  const key = crypto.randomUUID();
  for (let time = 0; time < 7; time += 1) {
    const answer = await ask(nawaina, 'POST', `captain/rides/${id}/start`, {
      token: captain.token,
      body,
      key,
    });
    expect(answer).toMatchObject({ status: 401, body: { code: 'code_wrong', triesLeft: 4 } });
  }
  expect(await codeOf(id)).toBe(old);
});

const offline = async () => {
  const { nawaina } = world;
  const { id } = await rideIn(nawaina, 'arrived', { customer, captain });
  // The phone was last heard of ten minutes ago, and typed the code five minutes ago.
  await letTimePass(nawaina, id, 600);
  return id;
};

test('AC-11 a wrong code typed offline starts the ride and the customer is asked; a right one asks nobody', async () => {
  const { nawaina } = world;
  const id = await offline();
  const wrong = another(await codeOf(id));
  const answer = await act(nawaina, captain, id, 'start', { code: wrong, ago: 300 });
  expect(answer).toMatchObject({ status: 200, body: { state: 'in_progress' } });
  expect(await theRide(id)).toMatchObject({ state: 'in_progress', question: 'in_his_car' });

  await clearStreets(nawaina);
  const other = await offline();
  good(await act(nawaina, captain, other, 'start', { code: await codeOf(other), ago: 300 }));
  expect(await theRide(other)).toMatchObject({ state: 'in_progress', question: null });
  expect(await marksOf(nawaina, other)).toEqual([]);
});

test('AC-11 whoever was heard at that time was not offline: it is an ordinary wrong try', async () => {
  const { nawaina } = world;
  const id = await offline();
  // Heard at the very moment at which the code is said to have been typed offline.
  good(await sendPosition(nawaina, captain, HERE));
  await letTimePass(nawaina, id, 300);
  const code = await codeOf(id);
  const answer = await act(nawaina, captain, id, 'start', { code: another(code), ago: 300 });
  expect(answer).toMatchObject({ status: 401, body: { code: 'code_wrong', triesLeft: 4 } });
  // Nor does it help to say it about this moment.
  const now = await act(nawaina, captain, id, 'start', { code: another(code, 2), ago: 0 });
  expect(now).toMatchObject({ status: 401, body: { code: 'code_wrong', triesLeft: 3 } });
  expect(await theRide(id)).toMatchObject({ state: 'arrived', question: null, code });
});

for (const says of ['no', 'yes', 'nothing'] as const) {
  test(`AC-11 the customer says ${says} to «هل أنت في سيارته؟»`, async () => {
    const { nawaina } = world;
    const id = await offline();
    good(await act(nawaina, captain, id, 'start', { code: another(await codeOf(id)), ago: 300 }));
    const price = (await theRide(id)).price;
    if (says !== 'nothing') {
      const answer = await answerOf(nawaina, customer, id, { question: 'in_his_car', answer: says });
      expect(answer.status).toBe(200);
    }
    const ride = await theRide(id);
    if (says === 'no') {
      expect(ride).toMatchObject({ state: 'cancelled', endedBy: 'customer', receipt: null, question: null });
      // The captain is told.
      expect(good(await workOf(nawaina, captain)).ride).toMatchObject({ id, state: 'cancelled' });
      const late = await act(nawaina, captain, id, 'finish', { place: THERE, received: 100_00 });
      expect(late.body.code).toBe('transition_refused');
    } else {
      expect(ride).toMatchObject({ state: 'in_progress', price });
      expect(ride.question).toBe(says === 'yes' ? null : 'in_his_car');
      good(await act(nawaina, captain, id, 'finish', { place: THERE, received: price }));
      expect(await theRide(id)).toMatchObject({ state: 'completed', receipt: { price, received: price } });
    }
    // The wrong code itself, and what the customer said to it, are on the ride for good.
    const kinds = (await eventsOf(nawaina, id)).map(({ kind }) => kind);
    expect(kinds).toContain('code_wrong_offline');
    const answered = kinds.filter((kind) => kind === 'in_his_car' || kind === 'not_in_his_car');
    expect(answered).toEqual(says === 'nothing' ? [] : [says === 'yes' ? 'in_his_car' : 'not_in_his_car']);
    expect(await marksOf(nawaina, id)).toContain('code_wrong_offline');
  });
}

test('AC-12 «لم يأتِ» is refused after 4 minutes at the pickup point, and after 5 it ends without a price', async () => {
  const { nawaina } = world;
  const { id } = await rideIn(nawaina, 'arrived', { customer, captain });
  await letTimePass(nawaina, id, 4 * 60);
  const early = await act(nawaina, captain, id, 'no-show');
  expect(early).toMatchObject({ status: 409, body: { code: 'transition_refused' } });
  expect((await theRide(id)).state).toBe('arrived');
  await letTimePass(nawaina, id, 61);
  expect((await act(nawaina, captain, id, 'no-show')).status).toBe(200);
  expect(await theRide(id)).toMatchObject({ state: 'no_show', receipt: null, endedBy: 'captain' });
  // Both are free again.
  await sleep(100);
  await works(nawaina, captain, HERE);
  await orderNow(nawaina, customer);
  await ring(nawaina, captain);
});
