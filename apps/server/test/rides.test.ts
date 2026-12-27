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
  await clearStreets(nawaina);
  const { id } = await rideIn(nawaina, 'accepted', { customer, captain });
  await letTimePass(nawaina, id, 6 * MINUTE);
  // Heard one second after the moment that it will name.
  good(await sendPosition(nawaina, captain, FAR));
  await letTimePass(nawaina, id, 6 * MINUTE);
  good(await sendPosition(nawaina, captain, HERE));
  good(await act(nawaina, captain, id, 'arrive', { ago: 6 * MINUTE + 1 }));
  const tooEarly = await act(nawaina, captain, id, 'no-show');
  expect(tooEarly).toMatchObject({ status: 409, body: { code: 'transition_refused' } });
  await letTimePass(nawaina, id, 5 * MINUTE);
  good(await act(nawaina, captain, id, 'no-show'));
});

test('RIDE-3 a new destination counts from where the car is when the customer agrees, and only when the captain can hear of it', async () => {
  const { nawaina } = world;
  await clearStreets(nawaina);
  const { id, price } = await rideIn(nawaina, 'in_progress', { customer, captain }, { to: FAR });
  good(await sendPosition(nawaina, captain, HERE));
  const near = await propose(id, THERE);
  // The car went on, past the place that was so cheap.
  good(await sendPosition(nawaina, captain, FAR));
  expect(await agree(id, near.id)).toMatchObject({ status: 409, body: { code: 'quote_expired' } });

  good(await sendPosition(nawaina, captain, HERE));
  const far = await propose(id, FAR);
  await letTimePass(nawaina, id, 31);
  expect(await agree(id, far.id)).toMatchObject({ status: 409, body: { code: 'captain_unreachable' } });
  expect(good(await rideOf(nawaina, customer, id))).toMatchObject({ price, to: FAR });
  // On the way there it does not matter how far the car has come.
  good(await sendPosition(nawaina, captain, HERE));
  const again = await propose(id, FAR);
  good(await sendPosition(nawaina, captain, MIDWAY));
  good(await agree(id, again.id));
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
  expect(started).toMatchObject({ state: 'in_progress', isCodeWrong: true });
  expect(JSON.stringify(started)).not.toContain(`"${code}"`);
  good(await act(nawaina, captain, id, 'finish', { ago: 10 * MINUTE, place: THERE, received: price }));
  expect(good(await rideOf(nawaina, customer, id))).toMatchObject({
    state: 'completed',
    question: 'in_his_car',
  });

  good(await answerOf(nawaina, customer, id, { question: 'in_his_car', answer: 'no' }));
  // A ride that has ended stays as it ended. The staff see what the customer said.
  expect(good(await rideOf(nawaina, customer, id))).toMatchObject({
    state: 'completed',
    question: null,
    price,
  });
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
    captains: (before.captains ?? 0) + people.captains.length,
    customers: (before.customers ?? 0) + people.customers.length,
  });
  const refused = prepare({ NAWAINA_DEVELOPMENT: '' });
  expect(refused.status).toBe(1);
  expect(refused.stderr).toContain('Only a server in development');
});
