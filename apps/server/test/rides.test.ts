// What the acceptance tests of S-012 do not name: the page «الرحلات» asks by itself, what its periods hold,
// a number that is asked for twice, and the invented people of `pnpm play`.

import { spawnSync } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { resolve } from 'node:path';
import { ask } from '@nawaina/test-environment/phones';
import {
  accept,
  act,
  answerOf,
  at,
  type Captain,
  type Customer,
  cancel,
  clearStreets,
  eventsOf,
  good,
  HERE,
  type Json,
  letTimePass,
  marksOf,
  newCaptain,
  newCustomer,
  orderNow,
  rideIn,
  rideOf,
  ring,
  sendPosition,
  THERE,
  workOf,
  works,
} from '@nawaina/test-environment/rides';
import { afterAll, beforeAll, expect, test } from 'vitest';
import { type Rides, startRides } from '../acceptance/rides/world.ts';

let world: Rides;
let customer: Customer;
let captain: Captain;
beforeAll(async () => {
  world = await startRides();
  customer = await newCustomer(world.nawaina);
  captain = await newCaptain(world.nawaina);
});
afterAll(() => world?.close());

async function asOwner(
  path: string,
  { method = 'GET', body, key = randomUUID() }: Json & { key?: string } = {},
) {
  const answer = await fetch(`${world.nawaina.apiUrl}/v1/admin/${path}`, {
    method: String(method),
    headers: {
      Cookie: world.owner.cookie,
      Origin: world.nawaina.webUrl,
      ...(method !== 'GET' && { 'Content-Type': 'application/json', 'Idempotency-Key': key }),
    },
    ...(method !== 'GET' && { body: JSON.stringify(body) }),
  });
  return { status: answer.status, body: (await answer.json()) as Json };
}
const cancelledRide = async () => {
  const { id } = await orderNow(world.nawaina, customer);
  good(await cancel(world.nawaina, customer, id));
  return id;
};

test('a page that asks by itself does not keep somebody signed in who has gone away', async () => {
  const lastUse = async () => {
    const [row] = await world.nawaina.query<{ at: Date }>(
      'select max(last_used_at) as at from staff_sessions where staff_id = $1',
      [world.owner.id],
    );
    return row?.at.getTime() ?? 0;
  };
  await world.nawaina.query(
    "update staff_sessions set last_used_at = last_used_at - interval '1 hour' where staff_id = $1",
    [world.owner.id],
  );
  const before = await lastUse();
  expect((await asOwner('rides?byItself=true')).status).toBe(200);
  expect(await lastUse()).toBe(before);
  expect((await asOwner('rides')).status).toBe(200);
  expect(await lastUse()).toBeGreaterThan(before);
});

test('every period holds the rides of its days in Syria, and the week begins on Sunday', async () => {
  const DAY = 24 * 60 * 60;
  const ids: string[] = [];
  for (let day = 0; day < 9; day += 1) {
    const id = await cancelledRide();
    await letTimePass(world.nawaina, id, day * DAY);
    ids.push(id);
  }
  const [today] = await world.nawaina.query<{ weekday: number; monthday: number }>(
    `select extract(dow from now() at time zone 'Asia/Damascus')::int as weekday,
       extract(day from now() at time zone 'Asia/Damascus')::int as monthday`,
  );
  if (!today) throw new Error('no day');
  const isIn = {
    today: (day: number) => day === 0,
    yesterday: (day: number) => day === 1,
    week: (day: number) => day <= today.weekday,
    month: (day: number) => day < today.monthday,
  };
  for (const [period, holds] of Object.entries(isIn)) {
    const { body } = await asOwner(`rides?period=${period}`);
    const shown = (body.rides as { id: string }[]).map(({ id }) => id).filter((id) => ids.includes(id));
    // Newest first is by number, which rises with every order.
    expect(shown, period).toEqual(ids.filter((_, day) => holds(day)).reverse());
  }
});

test('a number that is asked for twice with the same key is one line in the log and is not kept in the answer', async () => {
  const id = await cancelledRide();
  const key = randomUUID();
  const ask = { method: 'POST', key, body: { whose: 'customer' } };
  const [first, again] = [
    await asOwner(`rides/${id}/numbers`, ask),
    await asOwner(`rides/${id}/numbers`, ask),
  ];
  expect(first).toEqual({ status: first.status, body: { number: customer.number } });
  expect(first.status).toBeLessThan(300);
  expect(again).toEqual(first);
  const lines = await world.nawaina.query(
    "select id from audit_log where action = 'number_shown' and subject = $1",
    [id],
  );
  expect(lines).toHaveLength(1);
  const [kept] = await world.nawaina.query<{ kept: boolean }>(
    `select exists (select from admin_requests r where r::text like '%' || $1 || '%') as kept`,
    [customer.number],
  );
  expect(kept?.kept).toBe(false);
  // Nobody took this ride, so there is no captain whose number could be shown.
  expect(
    (await asOwner(`rides/${id}/numbers`, { ...ask, key: randomUUID(), body: { whose: 'captain' } })).status,
  ).toBe(404);
});

const MINUTE = 60;
/** 2.7 km away, and a place on the way there. */
const FAR = at(37.019455, 36.590178);
const MIDWAY = at(37.02429, 36.585991);
const propose = async (id: string, to: object) =>
  good(
    await ask(world.nawaina, 'POST', `rides/${id}/destination`, {
      token: customer.token,
      body: { to },
    }),
  );
const agree = (id: string, quoteId: unknown) =>
  answerOf(world.nawaina, customer, id, { question: 'new_destination', answer: 'yes', quoteId });

test('RIDE-22 a phone that was heard cannot say that it arrived long ago, to report a no-show at once', async () => {
  const { nawaina } = world;
  for (const { noShow, ends } of [
    { noShow: 0, ends: false },
    // In a gap of the connection the news is taken over, and the staff see it.
    { noShow: 40, ends: true },
  ]) {
    await clearStreets(nawaina);
    const { id } = await rideIn(nawaina, 'accepted', { customer, captain });
    // Heard one second after the moment that it will name, and three minutes later.
    await letTimePass(nawaina, id, 3 * MINUTE);
    good(await sendPosition(nawaina, captain, FAR));
    await letTimePass(nawaina, id, 3 * MINUTE);
    good(await sendPosition(nawaina, captain, FAR));
    await letTimePass(nawaina, id, 3 * MINUTE);
    good(await sendPosition(nawaina, captain, HERE));
    const arrived = good(await act(nawaina, captain, id, 'arrive', { ago: 6 * MINUTE + 1 }));
    // The phone counts to the moment at which it will be possible.
    expect(Date.parse(String(arrived.noShowAt)) - Date.now()).toBeGreaterThan(4.8 * MINUTE * 1_000);
    const answer = await act(nawaina, captain, id, 'no-show', { ago: noShow });
    if (ends) expect(await marksOf(nawaina, id)).toEqual(['late_too_early']);
    else {
      expect(answer).toMatchObject({ status: 409, body: { code: 'transition_refused' } });
      await letTimePass(nawaina, id, 5 * MINUTE);
      good(await act(nawaina, captain, id, 'no-show'));
    }
    expect(good(await rideOf(nawaina, customer, id)).state).toBe('no_show');
  }
});

test('RIDE-22 a phone that is heard all the time gains nothing by saying that it arrived 25 seconds ago', async () => {
  const { nawaina } = world;
  await clearStreets(nawaina);
  const { id } = await rideIn(nawaina, 'accepted', { customer, captain });
  for (let contact = 0; contact < 12; contact += 1) {
    await letTimePass(nawaina, id, 3);
    good(await sendPosition(nawaina, captain, HERE));
  }
  const arrived = good(await act(nawaina, captain, id, 'arrive', { ago: 25 }));
  expect(Date.parse(String(arrived.noShowAt)) - Date.now()).toBeGreaterThan(4.9 * MINUTE * 1_000);
});

test('RIDE-13 with less than five seconds left of the search nobody is asked any more', async () => {
  const { nawaina } = world;
  await clearStreets(nawaina);
  const { id } = await orderNow(nawaina, customer);
  await letTimePass(nawaina, id, 86);
  await works(nawaina, captain, HERE);
  await expect
    .poll(async () => good(await rideOf(nawaina, customer, id)).state, { timeout: 10_000 })
    .toBe('no_car');
  expect(await nawaina.query('select from ride_offers where ride_id = $1', [id])).toEqual([]);
});

test('AC-16 the connection goes right after a contact: everything that waited keeps its time and its meaning', async () => {
  const { nawaina } = world;
  await clearStreets(nawaina);
  const { id, price } = await rideIn(nawaina, 'accepted', { customer, captain });
  // Heard one second before the arrival, and then no more for an hour.
  good(await sendPosition(nawaina, captain, HERE));
  await letTimePass(nawaina, id, 60 * MINUTE);
  const { code } = good(await rideOf(nawaina, customer, id));
  // The phone is back, and says where it is before it sends what waited.
  good(await sendPosition(nawaina, captain, FAR));
  good(await act(nawaina, captain, id, 'arrive', { ago: 60 * MINUTE - 1 }));
  const wrong = code === '1234' ? '4321' : '1234';
  const started = good(await act(nawaina, captain, id, 'start', { ago: 57 * MINUTE, code: wrong }));
  expect(started).toMatchObject({ state: 'in_progress', wrongCode: 'asked' });
  const end = { ago: 45 * MINUTE, place: FAR, received: price };
  const ended = good(await act(nawaina, captain, id, 'finish', end));
  expect(ended).toMatchObject({ state: 'completed', receipt: { received: price } });
  const minutesAgo = (ended.steps as { at: string }[]).map(({ at }) =>
    Math.round((Date.now() - Date.parse(at)) / 60_000),
  );
  expect(minutesAgo.slice(-3)).toEqual([60, 57, 45]);
});

for (const { minutes, waited, last = 1, slow = 0 } of [
  { minutes: 8, waited: 6 * MINUTE },
  // The connection comes back right after «لم يأتِ».
  { minutes: 5.1, waited: 5 * MINUTE + 1 },
  // It is heard again, and what waited arrives only with the second try.
  { minutes: 5.1, waited: 5 * MINUTE + 1, slow: 20 },
  { minutes: 5.1, waited: 5 * MINUTE + 1, last: 4, slow: 60 },
]) {
  test(`RIDE-22 no customer while the phone was silent for ${minutes} minutes, and ${slow} seconds to catch up: the wait counts from the arrival`, async () => {
    const { nawaina } = world;
    await clearStreets(nawaina);
    const { id } = await rideIn(nawaina, 'accepted', { customer, captain });
    // The connection goes after this contact, and then the car arrives.
    good(await sendPosition(nawaina, captain, HERE));
    await letTimePass(nawaina, id, minutes * MINUTE);
    good(await sendPosition(nawaina, captain, HERE));
    await letTimePass(nawaina, id, slow);
    const ago = minutes * MINUTE + slow - last;
    good(await act(nawaina, captain, id, 'arrive', { ago }));
    expect(good(await act(nawaina, captain, id, 'no-show', { ago: ago - waited })).state).toBe('no_show');
    expect(await marksOf(nawaina, id)).toEqual([]);
  });
}

test('RIDE-3 the price of a new destination holds a minute while the car drives on, and only when the captain can hear of it', async () => {
  const { nawaina } = world;
  await clearStreets(nawaina);
  const { id, price } = await rideIn(nawaina, 'in_progress', { customer, captain }, { to: FAR });
  good(await sendPosition(nawaina, captain, HERE));
  const near = await propose(id, THERE);
  const holds = (Date.parse(String(near.endsAt)) - Date.now()) / 1_000;
  expect(holds).toBeGreaterThan(50);
  expect(holds).toBeLessThanOrEqual(61);
  await nawaina.query(
    `begin; set local session_replication_role = replica;
     update ride_quotes set ends_at = ends_at - interval '61 seconds' where id = '${near.id}'; commit;`,
  );
  expect(await agree(id, near.id)).toMatchObject({ status: 409, body: { code: 'quote_expired' } });

  const far = await propose(id, THERE);
  await letTimePass(nawaina, id, 31);
  expect(await agree(id, far.id)).toMatchObject({ status: 409, body: { code: 'captain_unreachable' } });
  expect(good(await rideOf(nawaina, customer, id))).toMatchObject({ price, to: FAR });
  // The car drives while the customer reads, and what they were shown is what they pay.
  good(await sendPosition(nawaina, captain, HERE));
  const again = await propose(id, THERE);
  good(await sendPosition(nawaina, captain, MIDWAY));
  good(await agree(id, again.id));
  expect(good(await rideOf(nawaina, customer, id))).toMatchObject({ price: again.price, to: THERE });
  good(await act(nawaina, captain, id, 'stop', { place: FAR, reason: 'car_broken' }));
});

test('AC-14 the connection goes a few seconds before the stop: the price is the one on the phone, in whole tens', async () => {
  const { nawaina } = world;
  for (const { shows, costs, marks } of [
    { shows: 'along', costs: 'along', marks: [] },
    { shows: 123_45, costs: 120_00, marks: ['shown_price_unknown'] },
  ]) {
    await clearStreets(nawaina);
    const { id } = await rideIn(nawaina, 'in_progress', { customer, captain }, { to: FAR });
    good(await sendPosition(nawaina, captain, MIDWAY));
    const work = good(await workOf(nawaina, captain)).ride as { priceAlong: { price: number }[] };
    const along = work.priceAlong.at(-2)?.price ?? 0;
    await letTimePass(nawaina, id, 10 * MINUTE);
    const stopped = await act(nawaina, captain, id, 'stop', {
      ...{ ago: 10 * MINUTE - 5, place: MIDWAY, reason: 'customer_wants_out' },
      shownPrice: shows === 'along' ? along : shows,
    });
    expect(good(stopped).price).toBe(costs === 'along' ? along : costs);
    expect(await marksOf(nawaina, id)).toEqual(marks);
    good(await act(nawaina, captain, id, 'finish', { place: MIDWAY, received: 0 }));
  }
});

test('RIDE-28 a wrong code and the end arrive together: both are told, and the customer may still answer', async () => {
  const { nawaina } = world;
  await clearStreets(nawaina);
  const { id, price } = await rideIn(nawaina, 'arrived', { customer, captain });
  const { code } = good(await rideOf(nawaina, customer, id));
  await letTimePass(nawaina, id, 30 * MINUTE);
  const wrong = code === '1234' ? '4321' : '1234';
  const started = good(await act(nawaina, captain, id, 'start', { ago: 20 * MINUTE, code: wrong }));
  expect(started).toMatchObject({ state: 'in_progress', wrongCode: 'asked' });
  expect(JSON.stringify(started)).not.toContain(`"${code}"`);
  good(await act(nawaina, captain, id, 'finish', { ago: 10 * MINUTE, place: THERE, received: price }));
  // The captain had waited for ten minutes, and five of them cost 20 (RIDE-22).
  const ended = { state: 'completed', price: price + 20_00 };
  expect(good(await rideOf(nawaina, customer, id))).toMatchObject({ ...ended, question: 'in_his_car' });

  good(await answerOf(nawaina, customer, id, { question: 'in_his_car', answer: 'no' }));
  const { ride: theirs } = good(await workOf(nawaina, captain)) as { ride: Json };
  expect(theirs.wrongCode).toBe('not_in_his_car');
  // A ride that has ended stays as it ended. The staff see what the customer said.
  expect(good(await rideOf(nawaina, customer, id))).toMatchObject({ ...ended, question: null });
  expect(await marksOf(nawaina, id)).toEqual(['code_wrong_offline', 'not_in_his_car']);
  expect((await eventsOf(nawaina, id)).at(-1)).toMatchObject({ kind: 'not_in_his_car', to: null });
});

test('after another destination and a withdrawal the next captain sees the way that the price is for, and has a log line of their own', async () => {
  const { nawaina } = world;
  await clearStreets(nawaina);
  const { id } = await rideIn(nawaina, 'accepted', { customer, captain });
  const key = randomUUID();
  const show = () => asOwner(`rides/${id}/numbers`, { method: 'POST', key, body: { whose: 'captain' } });
  expect((await show()).body).toEqual({ number: captain.number });
  const quote = await propose(id, FAR);
  good(await agree(id, quote.id));
  const other = await newCaptain(nawaina);
  await works(nawaina, other, HERE);
  good(await act(nawaina, captain, id, 'withdraw'));
  const offer = await ring(nawaina, other);
  expect(offer).toMatchObject({ price: quote.price, metres: quote.metres, minutes: quote.minutes });
  good(await accept(nawaina, other, offer.id));
  // The same request would now show the number of somebody else, without a line in the log.
  expect(await show()).toMatchObject({ status: 409, body: { code: 'idempotency_key_reused' } });
  good(await cancel(nawaina, customer, id));
});

test('`pnpm play` finds its people again, changes no prices that are there, and exists only in development', async () => {
  const cwd = resolve(import.meta.dirname, '..');
  const prepare = (more: Record<string, string>) =>
    spawnSync(
      process.execPath,
      [`${process.env.BUILD_FOLDER ? `${process.env.BUILD_FOLDER}/server` : 'dist'}/play-prepare.js`],
      {
        cwd,
        env: { ...process.env, ...world.nawaina.commandEnvironment, ...more },
        encoding: 'utf8',
      },
    );
  await world.nawaina.query('update staff set invented = true where id = $1', [world.owner.id]);
  const count = async () =>
    (
      await world.nawaina.query(`select (select count(*)::int from captains) as captains,
        (select count(*)::int from customers) as customers, (select count(*)::int from tariffs) as tariffs,
        (select count(*)::int from city_areas) as areas`)
    )[0] as Record<string, number>;
  const before = await count();
  expect(prepare({}).status).toBe(0);
  const people = JSON.parse(prepare({}).stdout.trim().split('\n').at(-1) ?? '');
  expect(await count()).toEqual({
    ...before,
    // Those who drive, and four about whom the office has to look at something.
    captains: (before.captains ?? 0) + people.captains.length + 4,
    // Those who order, five on two phones for the signals, and a suspended one.
    customers: (before.customers ?? 0) + people.customers.length + 6,
    // «حدود حلب», which nobody had drawn here.
    areas: (before.areas ?? 0) + 1,
  });
  const refused = prepare({ NAWAINA_DEVELOPMENT: '' });
  expect(refused.status).toBe(1);
  expect(refused.stderr).toContain('Only a server in development');
});
