// S-028, AC-13 and AC-14: three that were not paid, and what the team does for a customer. Sentences 13 and 14 of what
// the owner approved.
import { office } from '@nawaina/test-environment/captains';
import {
  acceptedFrom,
  allow,
  askCaptain,
  cancelFor,
  cancelledLate,
  decidePenalty,
  disallow,
  driven,
  object,
  objectionsAt,
  owedBy,
  penaltiesAt,
  rideAt,
  rideFor,
  type Two,
  waive,
} from '@nawaina/test-environment/penalties';
import {
  act,
  type Customer,
  cancel,
  good,
  HERE,
  letTimePass,
  newCaptain,
  order,
  orderNow,
  quoteFor,
  sendPosition,
  setAtWork,
} from '@nawaina/test-environment/rides';
import { customerAt } from '@nawaina/test-environment/signals';
import { openAccount, send } from '@nawaina/test-environment/staff';
import { afterAll, beforeAll, expect, test } from 'vitest';
import { type Penalties, startPenalties } from './world.ts';

let world: Penalties;
beforeAll(async () => {
  world = await startPenalties();
}, 120_000);
afterAll(() => world?.close());

const MINUTE = 60;
/** Three captains who were let down. */
async function three() {
  const { nawaina, both } = world;
  const two = await both();
  const captains = [two.captain, await newCaptain(nawaina), await newCaptain(nawaina)];
  const penalties = [];
  for (const captain of captains) {
    penalties.push(await cancelledLate(nawaina, { captain, customer: two.customer }));
  }
  return { customer: two.customer, captains, penalties, driver: await newCaptain(nawaina) };
}
const orderOf = async (customer: Customer) => {
  const { nawaina } = world;
  return order(nawaina, customer, good(await quoteFor(nawaina, customer)).id);
};
const refused = { status: 409, body: { code: 'penalties_open' } };
const lineOf = async (action: string) =>
  (
    await world.nawaina.query<{ who: string; subject: string; new: Record<string, unknown>; at: Date }>(
      `select staff_id::text as who, subject, new, happened_at as at from audit_log where action = $1 order by id desc limit 1`,
      [action],
    )
  )[0];

test('AC-13 D-093 with three unpaid an order is refused, and a price is still answered', async () => {
  const { nawaina, support } = world;
  const { customer, penalties } = await three();
  expect(await owedBy(nawaina, customer)).toMatchObject({ owed: 150_00, mustTalk: true });
  const quote = good(await quoteFor(nawaina, customer));
  expect(quote.cash).toMatchObject({ penalties: 150_00, due: 310_00 });
  expect(await order(nawaina, customer, quote.id)).toMatchObject(refused);
  // Objecting to all of them is no way around it.
  for (const { id } of penalties) good(await object(nawaina, customer, id));
  expect(await owedBy(nawaina, customer)).toMatchObject({ owed: 0, mustTalk: true });
  expect(await orderOf(customer)).toMatchObject(refused);
  // Past our code, too.
  await expect(
    nawaina.query(
      `insert into rides (customer_id, quote_id, vehicle_type, from_place, to_place, search_ends_at, next_step_at)
       select customer_id, id, vehicle_type, from_place, to_place, clock_timestamp(), clock_timestamp()
       from ride_quotes where id = $1`,
      [quote.id],
    ),
  ).rejects.toThrow('penalties_open');
  // The team waives one, which has an objection by now, and the order goes through.
  const [first] = penalties;
  expect(await waive(nawaina, support, customer, String(first?.id))).toMatchObject({
    ...{ status: 409, body: { code: 'penalty_closed', reason: 'objected' } },
  });
  good(await decidePenalty(nawaina, support, String(first?.id), 'waive', 'أول مرة'));
  expect(await owedBy(nawaina, customer)).toMatchObject({ mustTalk: false });
  const ride = good(await orderOf(customer));
  good(await cancel(nawaina, customer, String(ride.id)));
});

test('AC-13 «اسمح برحلة واحدة»: one ride collects all that are open, and not one that is looked at', async () => {
  const { nawaina, support, balanceOf, both } = world;
  const { customer, captains, penalties, driver } = await three();
  const one = await cancelledLateWithAllowance();
  expect(await owedBy(nawaina, customer)).toMatchObject({ mustTalk: true });
  good(await object(nawaina, customer, String(penalties[0]?.id)));
  expect(await allow(nawaina, support, customer)).toMatchObject({ status: 204 });
  // Twice is once.
  expect((await allow(nawaina, support, customer, 'مرة ثانية')).status).toBe(409);
  expect(await customerAt(nawaina, support, customer)).toMatchObject({
    ...{ mustTalk: false, allowance: { by: 'ريم الأحمد' } },
  });
  const ride = await driven(nawaina, { captain: driver, customer });
  expect(ride.cash).toMatchObject({ penalties: 150_00, due: 310_00 });
  const balances = await Promise.all([...captains, one].map((captain) => balanceOf(captain)));
  expect(balances).toEqual([0, 50_00, 50_00, 50_00]);
  expect(await customerAt(nawaina, support, customer)).toMatchObject({ allowance: null });

  // It is over with that ride: with three again nobody orders.
  for (let time = 1; time <= 2; time += 1) await cancelledLate(nawaina, { ...(await both()), customer });
  expect(await orderOf(customer)).toMatchObject(refused);

  /** A fourth one, which ends the permission that led to it. */
  async function cancelledLateWithAllowance() {
    const captain = await newCaptain(nawaina);
    good(await allow(nawaina, support, customer));
    await cancelledLate(nawaina, { captain, customer });
    expect(await customerAt(nawaina, support, customer)).toMatchObject({ allowance: null });
    expect(await orderOf(customer)).toMatchObject(refused);
    return captain;
  }
});

test('AC-13 a search without a car keeps the permission, and «تراجع» ends it', async () => {
  const { nawaina, support } = world;
  const { customer } = await three();
  good(await allow(nawaina, support, customer));
  const { id } = await orderNow(nawaina, customer);
  await nawaina.query(`update rides set search_ends_at = clock_timestamp(), next_step_at = clock_timestamp()
    where id = '${id}'`);
  await expect
    .poll(async () => (await rideFor(nawaina, customer, id)).state, { timeout: 15_000 })
    .toBe('no_car');
  const again = good(await orderOf(customer));
  good(await cancel(nawaina, customer, String(again.id)));
  good(await disallow(nawaina, support, customer));
  expect(await orderOf(customer)).toMatchObject(refused);
  expect((await disallow(nawaina, support, customer)).status).toBe(409);
  // Nobody allows somebody whom nothing stops.
  expect((await allow(nawaina, support, (await world.both()).customer)).status).toBe(409);
});

test('AC-14 a waiver: who, why and when are in the log, and the captain reads why nothing comes', async () => {
  const { nawaina, support, both, balanceOf } = world;
  const two = await both();
  const penalty = await cancelledLate(nawaina, two);
  const reason = 'ظرف طارئ، واعتذر';
  const file = await customerAt(nawaina, support, two.customer);
  expect(file.penalties).toMatchObject([{ id: penalty.id, amount: 50_00, state: 'open' }]);
  good(await waive(nawaina, support, two.customer, penalty.id, reason));
  const line = await lineOf('penalty_waived');
  expect(line).toMatchObject({
    who: support.id,
    subject: penalty.ride.id,
    new: { penalty: penalty.id, reason },
  });
  expect(Date.now() - new Date(line?.at ?? 0).getTime()).toBeLessThan(10_000);
  for (const shown of [
    await penaltiesAt(nawaina, two.captain),
    (await owedBy(nawaina, two.customer)).penalties,
  ]) {
    expect(shown).toMatchObject([{ id: penalty.id, state: 'waived', reason }]);
  }
  expect((await waive(nawaina, support, two.customer, penalty.id)).body).toMatchObject({
    ...{ code: 'penalty_closed', reason: 'waived' },
  });
  await driven(nawaina, { captain: await newCaptain(nawaina), customer: two.customer });
  expect(await balanceOf(two.captain)).toBe(0);
  // Only what belongs to this customer.
  const other = await both();
  const theirs = await cancelledLate(nawaina, other);
  expect((await waive(nawaina, support, two.customer, theirs.id)).status).toBe(404);
});

const atTheDoor = async (two: Two) => {
  const id = await acceptedFrom(world.nawaina, two);
  good(await sendPosition(world.nawaina, two.captain, HERE));
  return id;
};

test('AC-14 «ألغِ عن الزبون»: the log has who, why and when, and the customer reads that our team did it', async () => {
  const { nawaina, support, both } = world;
  const two = await both();
  const id = await atTheDoor(two);
  await letTimePass(nawaina, id, 3 * MINUTE);
  // The page says the cost of the minute before it asks.
  const cost = (minutes: number) =>
    office(nawaina, support, 'GET', `rides/${id}/cancelling?minutesAgo=${minutes}`);
  expect(good(await cost(0))).toMatchObject({ costs: 50_00 });
  expect(good(await cost(2))).toMatchObject({ costs: 0 });
  expect(await cancelFor(nawaina, support, id)).toMatchObject({
    ...{ status: 409, body: { code: 'cancel_costs_more', costs: 50_00 } },
  });
  const reason = 'اتصل بنا لأن هاتفه بلا إنترنت';
  good(await cancelFor(nawaina, support, id, { shownPenalty: 50_00, reason }));
  expect(await rideFor(nawaina, two.customer, id)).toMatchObject({
    ...{ state: 'cancelled', endedBy: 'customer', ending: { byTeam: true, penalty: { amount: 50_00 } } },
  });
  expect(await rideAt(nawaina, two.captain)).toMatchObject({ state: 'cancelled', ending: { byTeam: true } });
  expect(await lineOf('ride_cancelled')).toMatchObject({
    ...{ who: support.id, subject: id, new: { minutesAgo: 0, costs: 50_00, reason } },
  });
  await setAtWork(nawaina, two.captain, false);
});

test('AC-14 a cancellation for a call ten minutes ago costs what it cost then', async () => {
  const { nawaina, support, both } = world;
  const two = await both();
  const id = await acceptedFrom(nawaina, two);
  good(await act(nawaina, two.captain, id, 'arrive'));
  // Accepted eleven minutes ago, and the car came at once: one minute after that the customer called.
  await letTimePass(nawaina, id, 11 * MINUTE);
  expect((await rideFor(nawaina, two.customer, id)).cancelling).toMatchObject({ costs: 50_00 });
  for (const minutesAgo of [-1, 16, 2.5]) {
    expect((await cancelFor(nawaina, support, id, { minutesAgo })).status).toBe(400);
  }
  good(await cancelFor(nawaina, support, id, { minutesAgo: 10 }));
  expect(await rideFor(nawaina, two.customer, id)).toMatchObject({
    ...{ state: 'cancelled', ending: { why: 'just_accepted', byTeam: true, penalty: null } },
  });
  await setAtWork(nawaina, two.captain, false);

  // Late by now, and not at the time of the call.
  const late = await both();
  const other = await atTheDoor(late);
  await letTimePass(nawaina, other, 14 * MINUTE);
  expect((await rideFor(nawaina, late.customer, other)).cancelling).toMatchObject({ costs: 0, why: 'late' });
  good(await cancelFor(nawaina, support, other, { minutesAgo: 10, shownPenalty: 50_00 }));
  expect((await rideFor(nawaina, late.customer, other)).ending).toMatchObject({ penalty: { amount: 50_00 } });
  await setAtWork(nawaina, late.captain, false);
});

test('AC-14 a ride that has started, and one that is over, are not cancelled for anybody', async () => {
  const { nawaina, support, both } = world;
  const two = await both();
  const ride = await driven(nawaina, two);
  expect((await cancelFor(nawaina, support, ride.id)).body.code).toBe('transition_refused');
  // Without a captain yet it is free.
  const { id } = await orderNow(nawaina, two.customer);
  good(await cancelFor(nawaina, support, id));
  expect(await rideFor(nawaina, two.customer, id)).toMatchObject({ state: 'cancelled' });
});

test('AC-14 the page of the log says it in words: which ride, which objection, how much and why', async () => {
  const { nawaina, support, owner, both } = world;
  const two = await both();
  const first = await cancelledLate(nawaina, two);
  good(await waive(nawaina, support, two.customer, first.id, 'ظرف طارئ'));
  const second = await cancelledLate(nawaina, two);
  good(await object(nawaina, two.customer, second.id));
  good(await askCaptain(nawaina, support, second.id));
  good(await decidePenalty(nawaina, support, second.id, 'keep', 'كان في الطريق وفي موعده'));
  const id = await atTheDoor(two);
  await letTimePass(nawaina, id, 3 * MINUTE);
  good(await cancelFor(nawaina, support, id, { minutesAgo: 2, reason: 'غيّر رأيه' }));
  const answer = await send(nawaina, 'GET', `admin/log?kind=people&who=${support.id}`, {
    cookie: owner.cookie,
  });
  const { lines } = (await answer.json()) as { lines: Record<string, unknown>[] };
  const { number } = (await objectionsAt(nawaina, support)).find((row) => row.id === second.id) ?? {};
  const ride = good(await office(nawaina, support, 'GET', `rides/${id}`));
  expect(lines.slice(0, 4)).toMatchObject([
    { action: 'ride_cancelled', ride: ride.number, amount: 0, minutesAgo: 2, reason: 'غيّر رأيه' },
    {
      action: 'penalty_kept',
      objection: number,
      ride: second.ride.number,
      reason: 'كان في الطريق وفي موعده',
    },
    { action: 'penalty_asked', objection: number, ride: second.ride.number },
    { action: 'penalty_waived', ride: first.ride.number, reason: 'ظرف طارئ' },
  ]);
  // And the page of the ride does not say that the customer did it.
  expect(ride.events).toContainEqual(expect.objectContaining({ kind: 'cancelled_by_team' }));
  expect(ride.penalty).toBeNull();
  const late = good(await office(nawaina, support, 'GET', `rides/${second.ride.id}`));
  expect(late.penalty).toMatchObject({ id: second.id, customerId: two.customer.id, hasObjection: true });
});

test('AC-14 without the permission each is refused, also from outside the page', async () => {
  const { nawaina, accountant, both } = world;
  const two = await both();
  const penalty = await cancelledLate(nawaina, two);
  const reviewer = await openAccount(nawaina, 'captainReviewer', 'جمال المجرّب');
  const id = await atTheDoor(two);
  for (const staff of [accountant, reviewer]) {
    for (const answer of [
      await waive(nawaina, staff, two.customer, penalty.id),
      await allow(nawaina, staff, two.customer),
      await disallow(nawaina, staff, two.customer),
      await cancelFor(nawaina, staff, id),
    ]) {
      expect(answer).toMatchObject({ status: 403, body: { code: 'not_allowed' } });
    }
  }
  expect(await rideFor(nawaina, two.customer, id)).toMatchObject({ state: 'accepted' });
  good(await act(nawaina, two.captain, id, 'withdraw'));
  good(await cancel(nawaina, two.customer, id));
});
