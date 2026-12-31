// S-027, AC-1 and AC-2: four of the six patterns, each at its threshold and just below it. Sentence 24 of what the owner
// approved. The two that follow the car are in places.test.ts.
import { activate, fadi, good as gave, prepare } from '@nawaina/test-environment/captains';
import { openJoining, start } from '@nawaina/test-environment/joining';
import { aPhoneId, comesBack, rowsWith } from '@nawaina/test-environment/leaving';
import { ask, changeSetting, codeFor, inventedNumber } from '@nawaina/test-environment/phones';
import {
  accept,
  act,
  around,
  type Captain,
  type Customer,
  cancel,
  good,
  letTimePass,
  newCaptain,
  newCustomer,
  offerOf,
  orderNow,
  rideIn,
  ring,
  setAtWork,
  works,
} from '@nawaina/test-environment/rides';
import {
  closeSignal,
  DAY,
  letItLook,
  letTheWorldAge,
  openSignals,
  type Pattern,
  signalAt,
  signalsAt,
  suspendCustomer,
} from '@nawaina/test-environment/signals';
import { wholeRide } from '@nawaina/test-environment/writing';
import { afterAll, beforeAll, expect, test } from 'vitest';
import { type Signals, startSignals } from './world.ts';

let world: Signals;
beforeAll(async () => {
  world = await startSignals();
}, 120_000);
afterAll(() => world?.close());

const both = async () => ({
  captain: await newCaptain(world.nawaina),
  customer: await newCustomer(world.nawaina),
});
const seen = (whom: { id: string }, pattern: Pattern) =>
  openSignals(world.nawaina, world.owner, whom, pattern);
const rest = (captain: Captain) => setAtWork(world.nawaina, captain, false);

test('AC-1 «the same two people»: five rides in three days make a signal with the five, four and an older one do not', async () => {
  const { nawaina, owner } = world;
  const [often, older] = [await both(), await both()];
  await wholeRide(nawaina, older);
  await rest(older.captain);
  await letTheWorldAge(nawaina, 3 * DAY + 3_600);
  const rides: string[] = [];
  for (const [pair, count] of [
    [often, 5],
    [older, 4],
  ] as const) {
    for (let ride = 0; ride < count; ride += 1) {
      const id = await wholeRide(nawaina, pair);
      if (pair === often) rides.push(id);
    }
    await rest(pair.captain);
  }
  await letItLook(nawaina);
  await expect.poll(() => seen(often.captain, 'pair'), { timeout: 20_000 }).toHaveLength(1);
  expect(await seen(older.captain, 'pair')).toEqual([]);
  const [signal] = await seen(often.captain, 'pair');
  expect(signal).toMatchObject({ state: 'new', person: { side: 'captain', name: 'أحمد العلي' } });
  const { evidence } = await signalAt(nawaina, owner, signal?.id ?? '');
  expect(evidence.map(({ rideId }) => rideId)).toEqual(rides);

  // Looking again adds nothing.
  await letItLook(nawaina);
  expect(await seen(often.captain, 'pair')).toHaveLength(1);
});

test('AC-1 «the same two people»: whoever does it with two customers has one signal with the rides of both', async () => {
  const { nawaina, owner } = world;
  const { captain, customer } = await both();
  const second = await newCustomer(nawaina, 'سلمى');
  const once = await newCustomer(nawaina, 'هبة');
  const rides: string[] = [];
  for (const one of [customer, second]) {
    for (let ride = 0; ride < 5; ride += 1) rides.push(await wholeRide(nawaina, { captain, customer: one }));
  }
  await wholeRide(nawaina, { captain, customer: once });
  await rest(captain);
  await letItLook(nawaina);
  await expect.poll(() => seen(captain, 'pair'), { timeout: 20_000 }).toHaveLength(1);
  const [signal] = await seen(captain, 'pair');
  const { evidence } = await signalAt(nawaina, owner, signal?.id ?? '');
  expect(evidence.map(({ rideId }) => rideId)).toEqual(rides);
  expect(new Set(evidence.map(({ other }) => other)).size).toBe(2);
});

test('AC-1 a closed signal stays closed until there is new evidence', async () => {
  const { nawaina, support } = world;
  const pair = await both();
  for (let ride = 0; ride < 5; ride += 1) await wholeRide(nawaina, pair);
  await rest(pair.captain);
  await letItLook(nawaina);
  await expect.poll(() => seen(pair.captain, 'pair'), { timeout: 20_000 }).toHaveLength(1);
  const [first] = await seen(pair.captain, 'pair');
  good((await closeSignal(nawaina, support, first?.id ?? '')) as never);
  expect(await signalAt(nawaina, support, first?.id ?? '')).toMatchObject({
    ...{ state: 'nothing', reason: 'عنده سبب مقنع', by: 'ريم الأحمد' },
  });

  const control = await both();
  for (let ride = 0; ride < 5; ride += 1) await wholeRide(nawaina, control);
  await rest(control.captain);
  await letItLook(nawaina);
  await expect.poll(() => seen(control.captain, 'pair'), { timeout: 20_000 }).toHaveLength(1);
  expect(await seen(pair.captain, 'pair')).toEqual([]);

  await wholeRide(nawaina, pair);
  await rest(pair.captain);
  await letItLook(nawaina);
  await expect.poll(() => seen(pair.captain, 'pair'), { timeout: 20_000 }).toHaveLength(1);
  const [second] = await seen(pair.captain, 'pair');
  expect(second?.id).not.toBe(first?.id);
});

test('AC-1 «many accounts on one phone»: three in seven days, or two when one is suspended', async () => {
  const { nawaina, support } = world;
  const account = (phoneId: string) => comesBack(nawaina, inventedNumber(), {}, phoneId);
  const [three, two, suspended, longAgo] = [aPhoneId(), aPhoneId(), aPhoneId(), aPhoneId()];
  const old = await account(longAgo);
  await letTheWorldAge(nawaina, 7 * DAY + 3_600);
  const onThree = [await account(three), await account(three), await account(three)];
  const onTwo = [await account(two), await account(two)];
  const onOld = [old, await account(longAgo), await account(longAgo)];
  const bad = await account(suspended);
  expect((await suspendCustomer(nawaina, support, bad)).status).toBe(204);
  const besideBad = [bad, await account(suspended)];
  // One number twice on the same phone is one account.
  const [first] = onTwo;
  await comesBack(nawaina, first?.number ?? '', {}, two);
  await letItLook(nawaina);

  const about = async (people: Customer[]) =>
    (await Promise.all(people.map((one) => seen(one, 'phone')))).flat();
  await expect.poll(() => about(onThree), { timeout: 20_000 }).toHaveLength(1);
  expect(await about(besideBad)).toHaveLength(1);
  expect(await about(onTwo)).toEqual([]);
  expect(await about(onOld)).toEqual([]);
  const [signal] = await about(onThree);
  const page = await signalAt(nawaina, support, signal?.id ?? '');
  expect(page.accounts.map(({ id }) => id).sort()).toEqual(onThree.map(({ id }) => id).sort());
  const [other] = await about(besideBad);
  const accounts = (await signalAt(nawaina, support, other?.id ?? '')).accounts;
  expect(accounts.find(({ id }) => id === bad.id)?.isSuspended).toBe(true);
  // What the system calls the phone lies nowhere as it is.
  expect(await rowsWith(nawaina, [three])).toEqual([]);
});

test('AC-1 «many accounts on one phone»: a closed signal comes back when one of them is suspended later, and not when the signal itself did it', async () => {
  const { nawaina, support } = world;
  const three = async () => {
    const phoneId = aPhoneId();
    const people: Customer[] = [];
    for (let one = 0; one < 3; one += 1) {
      people.push(await comesBack(nawaina, inventedNumber(), {}, phoneId));
    }
    return people;
  };
  const about = async (people: Customer[]) =>
    (await Promise.all(people.map((one) => seen(one, 'phone'))))
      .flat()
      .filter(({ state }) => state === 'new');
  const [later, throughIt] = [await three(), await three()];
  await letItLook(nawaina);
  await expect.poll(() => about(later), { timeout: 20_000 }).toHaveLength(1);
  const [first] = await about(later);
  const [other] = await about(throughIt);
  good((await closeSignal(nawaina, support, first?.id ?? '')) as never);
  const [bad, alsoBad] = [later[0] as Customer, throughIt[0] as Customer];
  expect((await suspendCustomer(nawaina, support, bad)).status).toBe(204);
  expect((await suspendCustomer(nawaina, support, alsoBad, undefined, other?.id)).status).toBe(204);
  await letItLook(nawaina);
  await expect.poll(() => about(later), { timeout: 20_000 }).toHaveLength(1);
  expect(await about(throughIt)).toEqual([]);
});

test('AC-1 «many accounts on one phone» knows the phone of a captain who applied on it and never signed in again', async () => {
  const { nawaina, support, reviewer } = world;
  await openJoining(nawaina);
  const signIn = async (number: string, phoneId: string) => {
    const code = await codeFor(nawaina, number, 'captain');
    const body = { number, app: 'captain', code, phoneId };
    return String(good(await ask(nawaina, 'POST', 'sign-in/sessions', { body })).token);
  };
  // One began on the phone, the other came to the office first.
  for (const begins of ['phone', 'office'] as const) {
    const [phoneId, about] = [aPhoneId(), fadi()];
    if (begins === 'phone') good(await start(nawaina, await signIn(about.number, phoneId)));
    const ready = await prepare(nawaina, reviewer, about);
    if (begins === 'office') await signIn(about.number, phoneId);
    const { captainId } = gave<{ captainId: string }>(await activate(nawaina, reviewer, ready));
    const bad = await comesBack(nawaina, inventedNumber(), {}, phoneId);
    expect((await suspendCustomer(nawaina, support, bad)).status).toBe(204);
    await letItLook(nawaina);
    await expect.poll(() => seen({ id: captainId }, 'phone'), { timeout: 20_000 }).toHaveLength(1);
    // Nothing of the phone stays with the application.
    expect(
      await nawaina.query(
        `select 1 from phone_sessions where phone_mark is not null
         union all select 1 from sign_in_codes where phone_mark is not null`,
      ),
    ).toEqual([]);
  }
});

/** Accepted, and then given up by one of the two. */
async function givenUp(who: { captain: Captain; customer: Customer }, by: 'customer' | string) {
  const { nawaina } = world;
  const { id } = await rideIn(nawaina, 'accepted', who);
  if (by === 'customer') {
    good(await cancel(nawaina, who.customer, id));
    return;
  }
  good(await act(nawaina, who.captain, id, 'withdraw', { reason: by }));
  // The search goes on without them.
  good(await cancel(nawaina, who.customer, id));
}

test('AC-1 «many cancellations»: five in seven days after the acceptance, of either side, and a dangerous area does not count', async () => {
  const { nawaina } = world;
  const [customers, captains, dangerous, few] = [await both(), await both(), await both(), await both()];
  await givenUp(few, 'customer');
  await letTheWorldAge(nawaina, 7 * DAY + 3_600);
  for (let time = 0; time < 5; time += 1) {
    await givenUp(customers, 'customer');
    await rest(customers.captain);
    await givenUp(captains, 'car_broken');
    await rest(captains.captain);
    await givenUp(dangerous, time === 0 ? 'car_broken' : 'unsafe_area');
    await rest(dangerous.captain);
    if (time < 4) await givenUp(few, 'customer');
    await rest(few.captain);
  }
  await letItLook(nawaina);
  await expect.poll(() => seen(customers.customer, 'cancels'), { timeout: 20_000 }).toHaveLength(1);
  expect(await seen(captains.captain, 'cancels')).toHaveLength(1);
  // Whoever was only on the other side has done nothing.
  for (const one of [customers.captain, captains.customer, dangerous.captain, few.customer, few.captain]) {
    expect(await seen(one, 'cancels')).toEqual([]);
  }
});

test('AC-1 and AC-2 «low average»: below 4 with twenty ratings; offers go on in the same order, and nobody is stopped', async () => {
  const { nawaina, owner, support } = world;
  const [low, enough, few, better] = [await both(), await both(), await both(), await both()];
  const averageIs = (id: string, average: number, counted: number) =>
    nawaina.query(
      `insert into rating_averages (person_id, average, counted, changed_on)
       values ($1, $2, $3, (clock_timestamp() at time zone 'Asia/Damascus')::date)
       on conflict (person_id) do update set average = excluded.average, counted = excluded.counted`,
      [id, average, counted],
    );
  await averageIs(low.captain.id, 3.9, 20);
  await averageIs(low.customer.id, 3.9, 20);
  await averageIs(enough.captain.id, 4, 20);
  await averageIs(few.captain.id, 3.9, 19);
  await letItLook(nawaina);
  await expect.poll(() => seen(low.captain, 'average'), { timeout: 20_000 }).toHaveLength(1);
  expect(await seen(low.customer, 'average')).toHaveLength(1);
  expect(await seen(enough.captain, 'average')).toEqual([]);
  expect(await seen(few.captain, 'average')).toEqual([]);
  const { fresh, signals } = await signalsAt(nawaina, support);
  expect(fresh).toBe(signals.filter(({ state }) => state === 'new').length);

  // The one with the signal stands nearer, so the first offer is theirs, whoever the customer is.
  await changeSetting(nawaina, 'captainsPerRound', 1);
  await works(nawaina, low.captain, around(0));
  await works(nawaina, better.captain, around(4));
  const { id } = await orderNow(nawaina, low.customer);
  const offer = await ring(nawaina, low.captain);
  expect(await offerOf(nawaina, better.captain)).toBeNull();
  good(await accept(nawaina, low.captain, offer.id));
  await letTimePass(nawaina, id, 5);
  const stopped = await nawaina.query(
    'select id from suspensions where captain_id = $1 union all select id from customer_suspensions where customer_id = $2',
    [low.captain.id, low.customer.id],
  );
  expect(stopped).toEqual([]);
  expect((await signalsAt(nawaina, owner)).signals.length).toBeGreaterThan(0);
});
