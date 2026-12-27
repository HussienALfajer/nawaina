// S-012, AC-1, AC-2, AC-18 and AC-21: prices, orders, and whose ride it is. Sentences 12, 15 and 21 of
// what the owner approved.
import { randomUUID } from 'node:crypto';
import { approveTariff, periods, RATES } from '@nawaina/test-environment/city';
import { type Answer, ask } from '@nawaina/test-environment/phones';
import {
  accept,
  act,
  type Captain,
  type Customer,
  clearStreets,
  good,
  HERE,
  newCaptain,
  newCustomer,
  order,
  orderNow,
  quoteFor,
  refuse,
  rideOf,
  ring,
  signInAgain,
  THERE,
  until,
  workOf,
  works,
} from '@nawaina/test-environment/rides';
import { send } from '@nawaina/test-environment/staff';
import { afterAll, beforeAll, beforeEach, expect, test } from 'vitest';
import { type Rides, startRides } from './world.ts';

let world: Rides;
let khaled: Customer;
let huda: Customer;
let captain: Captain;
beforeAll(async () => {
  world = await startRides();
  [khaled, huda, captain] = await Promise.all([
    newCustomer(world.nawaina),
    newCustomer(world.nawaina, 'هدى'),
    newCaptain(world.nawaina),
  ]);
});
afterAll(() => world?.close());
beforeEach(() => clearStreets(world.nawaina));

/** Without what differs from one answer to the next. */
const shape = ({ status, body: { requestId: _, ...body } }: Answer) => ({ status, body });
const ridesOf = async (customer: Customer) =>
  world.nawaina.query<{ id: string; state: string }>('select id, state from rides where customer_id = $1', [
    customer.id,
  ]);
const runOut = (quoteId: unknown) =>
  world.nawaina.query(`begin; set local session_replication_role = replica;
    update ride_quotes set ends_at = clock_timestamp() - interval '1 second' where id = '${quoteId}'; commit;`);

test('AC-1 a quote shows price, minutes and kilometres, and holds 5 minutes although the tariff changes', async () => {
  const { nawaina, owner } = world;
  const asked = Date.now();
  const quote = good(await quoteFor(nawaina, khaled));
  const way = await world.way(HERE, THERE);
  expect(quote).toMatchObject({ metres: way.metres, minutes: Math.ceil(way.seconds / 60) });
  expect(quote.price).toBe(world.cost(way));
  const lasts = Date.parse(String(quote.endsAt)) - asked;
  expect(lasts).toBeGreaterThan(295_000);
  expect(lasts).toBeLessThan(310_000);

  // Cheaper from now on, because a price that rises cannot start now.
  const [latest] = await nawaina.query<{ id: string }>('select id from tariffs order by number desc limit 1');
  const cheap = { ...RATES, opening: 10_00, kmInside: 10_00, minimum: 10_00 };
  const changed = await approveTariff(nawaina, owner, periods(cheap), 'now', latest?.id);
  expect(changed.status).toBe(201);
  try {
    expect(good(await ask(nawaina, 'GET', `quotes/${quote.id}`, { token: khaled.token }))).toEqual(quote);
    expect(good(await quoteFor(nawaina, khaled)).price).toBeLessThan(quote.price as number);
    expect(good(await order(nawaina, khaled, quote.id)).price).toBe(quote.price);
  } finally {
    // The first tariff again, for the other tests. Written by hand, because it rises.
    await nawaina.query(`begin; set local session_replication_role = replica;
      delete from tariffs where id <> '${latest?.id}'; commit;`);
  }
});

test('AC-1 AC-2 another customer hears that the quote does not exist, and cannot order with it', async () => {
  const { nawaina } = world;
  const quote = good(await quoteFor(nawaina, khaled));
  const nothing = shape(await ask(nawaina, 'GET', `quotes/${randomUUID()}`, { token: huda.token }));
  expect(nothing).toMatchObject({ status: 404, body: { code: 'not_found' } });
  expect(shape(await ask(nawaina, 'GET', `quotes/${quote.id}`, { token: huda.token }))).toEqual(nothing);
  expect(shape(await ask(nawaina, 'GET', `quotes/${quote.id}`, { token: captain.token })).status).toBe(404);
  const stolen = await order(nawaina, huda, quote.id);
  expect(shape(stolen)).toEqual(shape(await order(nawaina, huda, randomUUID())));
  expect(stolen.status).toBe(404);
  expect(await ridesOf(huda)).toEqual([]);
  // Its owner still can.
  expect((await order(nawaina, khaled, quote.id)).status).toBe(201);
});

test('AC-2 50 orders with one key make one ride at the price of the quote', async () => {
  const { nawaina } = world;
  const quote = good(await quoteFor(nawaina, khaled));
  const key = randomUUID();
  const answers = await Promise.all(Array.from({ length: 50 }, () => order(nawaina, khaled, quote.id, key)));
  expect(new Set(answers.map(({ status }) => status))).toEqual(new Set([201]));
  expect(new Set(answers.map(({ body }) => body.id)).size).toBe(1);
  for (const { body } of answers) expect(body).toMatchObject({ price: quote.price, state: 'searching' });
  expect(await ridesOf(khaled)).toHaveLength(1);
});

test('AC-2 a quote that was used or has run out makes no ride', async () => {
  const { nawaina } = world;
  const first = good(await quoteFor(nawaina, khaled));
  const ride = good(await order(nawaina, khaled, first.id));
  good(await ask(nawaina, 'POST', `rides/${ride.id}/cancel`, { token: khaled.token, body: {} }));
  const again = await order(nawaina, khaled, first.id);
  expect(again).toMatchObject({ status: 409, body: { code: 'quote_expired' } });

  const second = good(await quoteFor(nawaina, khaled));
  await runOut(second.id);
  const late = await order(nawaina, khaled, second.id);
  expect(late).toMatchObject({ status: 409, body: { code: 'quote_expired' } });
  expect(await ridesOf(khaled)).toHaveLength(1);

  // Two orders with one quote at the same moment, each with a key of its own.
  const third = good(await quoteFor(nawaina, khaled));
  const both = await Promise.all([1, 2].map(() => order(nawaina, khaled, third.id)));
  expect(both.filter(({ status }) => status === 201)).toHaveLength(1);
  expect(await ridesOf(khaled)).toHaveLength(2);
});

test('AC-2 with an active ride a second order answers with that ride, also when both arrive at once', async () => {
  const { nawaina } = world;
  const quotes = await Promise.all([1, 2, 3].map(async () => good(await quoteFor(nawaina, khaled)).id));
  const answers = await Promise.all(quotes.map((quote) => order(nawaina, khaled, quote)));
  const [ride, ...none] = answers.filter(({ status }) => status === 201);
  expect(none).toEqual([]);
  const refused = answers.filter(({ status }) => status !== 201);
  expect(refused).toHaveLength(2);
  for (const answer of refused) {
    expect(answer).toMatchObject({ status: 409, body: { code: 'ride_active', rideId: ride?.body.id } });
  }
  expect(await ridesOf(khaled)).toHaveLength(1);
});

test('AC-2 an order that was given up ends its ride, and makes none when it arrives afterwards', async () => {
  const { nawaina } = world;
  const giveUp = (orderKey: string) =>
    ask(nawaina, 'POST', 'rides/give-up', { token: khaled.token, body: { orderKey } });
  // The order did arrive, and only its answer was lost.
  const [arrived, late] = [randomUUID(), randomUUID()];
  const ride = good(await order(nawaina, khaled, good(await quoteFor(nawaina, khaled)).id, arrived));
  expect(good(await giveUp(arrived))).toMatchObject({ ride: { id: ride.id, state: 'cancelled' } });

  // It did not arrive, and does so later.
  const quote = good(await quoteFor(nawaina, khaled));
  expect(good(await giveUp(late))).toMatchObject({ ride: null });
  expect((await order(nawaina, khaled, quote.id, late)).status).toBe(409);
  expect((await ridesOf(khaled)).map(({ state }) => state)).toEqual(['cancelled']);
});

test('AC-18 a stranger, a captain who refused, one who withdrew and an ended session: the ride does not exist', async () => {
  const { nawaina } = world;
  const [refuses, withdraws, third] = await Promise.all([1, 2, 3].map(() => newCaptain(nawaina)));
  if (!refuses || !withdraws || !third) throw new Error('three captains');
  for (const one of [refuses, withdraws, third]) await works(nawaina, one, HERE);
  const { id } = await orderNow(nawaina, khaled);
  good(await refuse(nawaina, refuses, (await ring(nawaina, refuses)).id));
  good(await accept(nawaina, withdraws, (await ring(nawaina, withdraws)).id));
  good(await act(nawaina, withdraws, id, 'withdraw'));
  good(await accept(nawaina, third, (await ring(nawaina, third)).id));

  const oldPhone = huda.token;
  huda = { ...huda, token: await signInAgain(nawaina, huda, 'customer') };
  const oldCaptain = captain.token;
  captain = { ...captain, token: await signInAgain(nawaina, captain, 'captain') };

  const missing = randomUUID();
  const now = { happenedAt: new Date().toISOString(), sentAt: new Date().toISOString() };
  const moment = { place: HERE, accuracy: 8, ...now };
  const requests: { app: 'customer' | 'captain'; method: string; path: string; body?: unknown }[] = [
    { app: 'customer', method: 'GET', path: '' },
    { app: 'customer', method: 'GET', path: '/captain-photo' },
    { app: 'customer', method: 'POST', path: '/cancel', body: {} },
    { app: 'customer', method: 'POST', path: '/destination', body: { to: THERE } },
    { app: 'customer', method: 'POST', path: '/answers', body: { question: 'in_his_car', answer: 'no' } },
    { app: 'captain', method: 'GET', path: '' },
    { app: 'captain', method: 'POST', path: '/arrive', body: moment },
    { app: 'captain', method: 'POST', path: '/start', body: { ...moment, code: '1234' } },
    { app: 'captain', method: 'POST', path: '/withdraw', body: {} },
    { app: 'captain', method: 'POST', path: '/no-show', body: moment },
    { app: 'captain', method: 'POST', path: '/stop', body: { ...moment, reason: 'car_broken' } },
    { app: 'captain', method: 'POST', path: '/finish', body: { ...moment, received: 100_00 } },
  ];
  const strangers = {
    customer: [huda.token, oldPhone],
    captain: [refuses.token, withdraws.token, oldCaptain],
  };
  for (const { app, method, path, body } of requests) {
    for (const token of strangers[app]) {
      const at = (rideId: string) =>
        ask(nawaina, method, `${app === 'captain' ? 'captain/' : ''}rides/${rideId}${path}`, { token, body });
      const answer = shape(await at(id));
      expect(answer, `${method} ${app} ${path}`).toMatchObject({ status: 404, body: { code: 'not_found' } });
      expect(answer).toEqual(shape(await at(missing)));
    }
  }
  // Nothing of all that did anything, and nobody finds it in a list.
  expect(good(await rideOf(nawaina, khaled, id))).toMatchObject({ state: 'accepted' });
  expect(good(await ask(nawaina, 'GET', 'rides', { token: huda.token })).rides).toEqual([]);
  expect(good(await ask(nawaina, 'GET', 'captain/rides', { token: withdraws.token })).rides).toEqual([]);
  expect(good(await workOf(nawaina, withdraws)).ride).toBeNull();
  // The phone that was left behind still learns why it is out.
  expect(await ask(nawaina, 'GET', 'rides', { token: oldPhone })).toMatchObject({
    status: 401,
    body: { code: 'signed_out', reason: 'other_phone' },
  });
});

test('AC-21 while all new orders are stopped nobody orders and hears why, and running rides finish', async () => {
  const { nawaina, owner } = world;
  const pause = (ordersPaused: string | null) =>
    send(nawaina, 'POST', 'admin/settings', { cookie: owner.cookie, body: { ordersPaused } });
  await works(nawaina, captain, HERE);
  const quote = good(await quoteFor(nawaina, huda));
  const running = await orderNow(nawaina, khaled);
  expect((await pause('roads_unsafe')).status).toBe(200);
  try {
    expect(await order(nawaina, huda, quote.id)).toMatchObject({
      status: 409,
      body: { code: 'orders_paused', reason: 'roads_unsafe' },
    });
    expect(await ridesOf(huda)).toEqual([]);

    // It was looking for a captain when everything stopped, and finds one.
    good(await accept(nawaina, captain, (await ring(nawaina, captain)).id));
    good(await act(nawaina, captain, running.id, 'arrive'));
    const { code } = good(await rideOf(nawaina, khaled, running.id));
    good(await act(nawaina, captain, running.id, 'start', { code }));
    const received = running.price;
    good(await act(nawaina, captain, running.id, 'finish', { place: THERE, received }));
    await until('the end', async () => good(await rideOf(nawaina, khaled, running.id)).state === 'completed');
  } finally {
    await pause(null);
  }
  expect((await order(nawaina, huda, quote.id)).status).toBe(201);
});
