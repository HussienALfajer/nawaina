// S-028, AC-8 to AC-10: the next ride collects a penalty, and the captain who was let down gets all of it. Sentences 8
// to 10 of what the owner approved.
import { randomUUID } from 'node:crypto';
import { offered, ratesAre, setTerms, standingOf } from '@nawaina/test-environment/commission';
import { complain, complained, complaintAt, discountOf } from '@nawaina/test-environment/complaints';
import { report, reportOf, statementOf } from '@nawaina/test-environment/corrections';
import {
  acceptedFrom,
  type Cash,
  cancelledLate,
  cancelShown,
  didNotCome,
  driven,
  owedBy,
  penaltiesAt,
  rideAt,
  rideFor,
  startedAfter,
} from '@nawaina/test-environment/penalties';
import { ask } from '@nawaina/test-environment/phones';
import {
  act,
  around,
  cancel,
  good,
  letTimePass,
  newCaptain,
  order,
  quoteFor,
  setAtWork,
  THERE,
  workOf,
} from '@nawaina/test-environment/rides';
import { afterAll, beforeAll, expect, test } from 'vitest';
import { codeOf } from '../money/world.ts';
import { type Penalties, startPenalties } from './world.ts';

let world: Penalties;
beforeAll(async () => {
  world = await startPenalties();
}, 120_000);
afterAll(() => world?.close());

const MINUTE = 60;
const of210: Cash = { price: 160_00, waiting: 0, discount: 0, penalties: 50_00, due: 210_00 };
/** A customer with a penalty for one captain, and another one who takes the next ride. */
async function afterPenalty() {
  const { nawaina, both } = world;
  const first = await both();
  const penalty = await cancelledLate(nawaina, first);
  const captain = await newCaptain(nawaina);
  return { first, penalty, two: { captain, customer: first.customer } };
}

test('AC-8 MON-21 home, price, offer, both pages of the cash and the receipt say 210 in its parts', async () => {
  const { nawaina, balanceOf, movedFor, expectSound } = world;
  const { first, penalty, two } = await afterPenalty();
  const home = good(await ask(nawaina, 'GET', 'rides/current', { token: two.customer.token }));
  expect(home).toMatchObject({ owed: 50_00, mustTalk: false });
  const quote = good(await quoteFor(nawaina, two.customer));
  expect(quote).toMatchObject({ price: 160_00, cash: of210 });
  const { rideId, offer } = await offered(nawaina, two);
  expect(offer).toMatchObject({
    ...{ price: 160_00, cash: of210, ownPenalties: 0, commission: { amount: 16_00 } },
  });
  good(await cancel(nawaina, two.customer, rideId));
  good(await setAtWork(nawaina, two.captain, false));
  // Cancelled before anybody came: it is still owed, and nothing was added.
  expect(await owedBy(nawaina, two.customer)).toMatchObject({ owed: 50_00 });

  const id = await startedAfter(nawaina, two);
  for (const ride of [await rideFor(nawaina, two.customer, id), await rideAt(nawaina, two.captain)]) {
    expect(ride).toMatchObject({ price: 160_00, cash: of210 });
  }
  expect(await owedBy(nawaina, two.customer)).toMatchObject({ penalties: [{ isCollecting: true }] });
  good(await act(nawaina, two.captain, id, 'finish', { place: THERE, received: 210_00 }));
  expect(await rideFor(nawaina, two.customer, id)).toMatchObject({
    ...{ cash: of210, receipt: { price: 160_00, received: 210_00 } },
  });
  expect(await balanceOf(two.captain)).toBe(-50_00 - 16_00);
  expect(await balanceOf(first.captain)).toBe(50_00);
  expect(await movedFor(penalty.id)).toEqual({
    entries: 1,
    amounts: [
      [first.captain.id, 50_00],
      [two.captain.id, -50_00],
    ],
  });
  expect(await owedBy(nawaina, two.customer)).toMatchObject({ owed: 0 });
  expect(await penaltiesAt(nawaina, first.captain)).toMatchObject([{ id: penalty.id, state: 'paid' }]);

  // Both statements say what it was, and of which ride.
  const [gave, got] = [await statementOf(nawaina, two.captain), await statementOf(nawaina, first.captain)];
  const number = (await rideFor(nawaina, two.customer, id)).number;
  expect(gave.lines.find(({ kind }) => kind === ('penalty' as never))).toMatchObject({
    ...{ amount: -50_00, about: { ride: number, rideId: id } },
  });
  expect(got.lines).toMatchObject([
    { kind: 'penalty', amount: 50_00, about: { ride: penalty.ride.number, rideId: penalty.ride.id } },
  ]);
  // CAP-25: another captain gave cash for it, so it can be paid out.
  expect(got.refund).toMatchObject({ most: 50_00 });
  await expectSound();
});

test('AC-8 one of the postings fails: nothing is saved, and the next try does all of it', async () => {
  const { nawaina, balanceOf, movedFor } = world;
  const { first, penalty, two } = await afterPenalty();
  const id = await startedAfter(nawaina, two);
  const key = randomUUID();
  const finish = () => act(nawaina, two.captain, id, 'finish', { place: THERE, received: 210_00, key });
  await nawaina.query(`
    create function break_it() returns trigger language plpgsql as $$ begin
      if new.kind = 'penalty_moved' then raise 'broken by a test'; end if; return new; end $$;
    create trigger break_it before insert on ledger_entries for each row execute function break_it()`);
  try {
    expect((await finish()).status).toBeGreaterThanOrEqual(500);
    expect(await rideAt(nawaina, two.captain)).toMatchObject({ state: 'in_progress' });
    expect(await balanceOf(two.captain)).toBe(0);
    expect(await owedBy(nawaina, two.customer)).toMatchObject({ penalties: [{ state: 'open' }] });
  } finally {
    await nawaina.query('drop trigger break_it on ledger_entries; drop function break_it()');
  }
  good(await finish());
  expect((await movedFor(penalty.id)).entries).toBe(1);
  expect(await balanceOf(first.captain)).toBe(50_00);
  await setAtWork(nawaina, two.captain, false);
});

test('AC-8 fifty ends at the same moment move it once', async () => {
  const { nawaina, balanceOf, movedFor, expectSound } = world;
  const { first, penalty, two } = await afterPenalty();
  const id = await startedAfter(nawaina, two);
  // Some are the same request again, and some are new ones.
  const keys = Array.from({ length: 5 }, () => randomUUID());
  const how = { place: THERE, received: 210_00, happenedAt: new Date().toISOString() };
  const answers = await Promise.all(
    Array.from({ length: 50 }, (_, at) =>
      act(nawaina, two.captain, id, 'finish', { ...how, key: keys[at % 5] as string }),
    ),
  );
  expect(answers.filter(({ status }) => status < 300)).toHaveLength(10);
  expect((await movedFor(penalty.id)).entries).toBe(1);
  expect(await balanceOf(first.captain)).toBe(50_00);
  expect(await balanceOf(two.captain)).toBe(-66_00);
  await setAtWork(nawaina, two.captain, false);
  await expectSound();
});

test('AC-8 an end that arrives late from a phone without internet moves it once', async () => {
  const { nawaina, balanceOf } = world;
  const { first, two } = await afterPenalty();
  const id = await startedAfter(nawaina, two);
  await letTimePass(nawaina, id, 30 * MINUTE);
  const key = randomUUID();
  const happenedAt = new Date(Date.now() - 10 * MINUTE * 1_000).toISOString();
  const send = () =>
    act(nawaina, two.captain, id, 'finish', { place: THERE, received: 210_00, key, happenedAt });
  for (let time = 1; time <= 3; time += 1) good(await send());
  expect(await balanceOf(first.captain)).toBe(50_00);
  expect(await balanceOf(two.captain)).toBe(-66_00);
  await setAtWork(nawaina, two.captain, false);
});

test('AC-8 with the same captain nothing is posted, and the penalty is paid', async () => {
  const { nawaina, both, balanceOf, movedFor } = world;
  const two = await both();
  const penalty = await didNotCome(nawaina, two);
  // Before, during and after it the captain reads that this money is their own.
  const { rideId, offer } = await offered(nawaina, two);
  expect(offer).toMatchObject({ cash: of210, ownPenalties: 50_00 });
  good(await cancel(nawaina, two.customer, rideId));
  await setAtWork(nawaina, two.captain, false);
  const ride = await driven(nawaina, two, { received: 210_00 });
  expect(ride.cash).toEqual(of210);
  const listed = good(await ask(nawaina, 'GET', 'captain/rides', { token: two.captain.token })) as {
    rides: unknown[];
  };
  for (const shown of [await rideAt(nawaina, two.captain), listed.rides[0]]) {
    expect(shown).toMatchObject({ cash: of210, ownPenalties: 50_00 });
  }
  expect((await movedFor(penalty.id)).entries).toBe(0);
  expect(await balanceOf(two.captain)).toBe(-16_00);
  expect(await owedBy(nawaina, two.customer)).toMatchObject({ owed: 0 });
});

test('AC-8 the database refuses a paid penalty without its entry, a second entry, and a change afterwards', async () => {
  const { nawaina } = world;
  const { first, penalty, two } = await afterPenalty();
  const post = (amount: number) =>
    nawaina.query('select post_ledger_entry($1::jsonb)', [
      JSON.stringify({
        ...{ idempotency_key: randomUUID(), position: 1, kind: 'penalty_moved', source_type: 'penalty' },
        ...{ source_id: penalty.id, maker_type: 'system', used_values: {} },
        lines: [
          { kind: 'captain_balance', owner_id: two.captain.id, amount, currency: 'SYP' },
          { kind: 'captain_balance', owner_id: first.captain.id, amount: -amount, currency: 'SYP' },
        ],
      }),
    ]);
  const nothing = 'nothing refused it';
  expect(await codeOf(post(50_00))).not.toBe(nothing);
  const change = (set: string) =>
    codeOf(nawaina.query(`update ride_penalties set ${set} where id = '${penalty.id}'`));
  expect(await change(`state = 'paid'`)).not.toBe(nothing);
  expect(await change('amount = 1000')).not.toBe(nothing);
  expect(await change(`collected_by = ride_id`)).not.toBe(nothing);
  // Only with the account of one of the two.
  expect(await change(`state = 'lapsed'`)).not.toBe(nothing);
  await driven(nawaina, two);
  expect(await codeOf(post(50_00))).not.toBe(nothing);
  for (const set of [`state = 'open'`, `state = 'waived'`, `collected_by = null`]) {
    expect(await change(set), set).not.toBe(nothing);
  }
  expect(await codeOf(nawaina.query(`delete from ride_penalties where id = '${penalty.id}'`))).not.toBe(
    nothing,
  );
});

test('AC-9 210 due and 160 received: the penalty stays open and moves nothing', async () => {
  const { nawaina, balanceOf, movedFor } = world;
  const { first, penalty, two } = await afterPenalty();
  const ride = await driven(nawaina, two, { received: 160_00 });
  // The receipt says what was paid, and the penalty is no part of it.
  expect(ride).toMatchObject({ receipt: { received: 160_00 }, cash: { penalties: 0, due: 160_00 } });
  expect(await balanceOf(two.captain)).toBe(-16_00);
  expect(await balanceOf(first.captain)).toBe(0);
  expect((await movedFor(penalty.id)).entries).toBe(0);
  expect(await owedBy(nawaina, two.customer)).toMatchObject({
    ...{ owed: 50_00, penalties: [{ id: penalty.id, state: 'open', isCollecting: false }] },
  });
  // The next one collects it.
  await driven(nawaina, two);
  expect(await balanceOf(first.captain)).toBe(50_00);
});

test('AC-9 with two of 50 and 210 received the older one is paid', async () => {
  const { nawaina, both, balanceOf } = world;
  const [one, other] = [await both(), await both()];
  const { customer } = one;
  await cancelledLate(nawaina, one);
  await cancelledLate(nawaina, { captain: other.captain, customer });
  const captain = await newCaptain(nawaina);
  const ride = await driven(nawaina, { captain, customer }, { received: 210_00 });
  expect(ride.cash).toMatchObject({ penalties: 50_00 });
  expect([await balanceOf(one.captain), await balanceOf(other.captain)]).toEqual([50_00, 0]);
  expect(await owedBy(nawaina, customer)).toMatchObject({ owed: 50_00 });
});

test('AC-9 with 200 and 50 open and 210 received the one of 50 is paid', async () => {
  const { nawaina, both, balanceOf, costs } = world;
  const [one, other] = [await both(), await both()];
  const { customer } = one;
  await costs(160_00, 200_00);
  await cancelledLate(nawaina, one);
  await costs(160_00);
  await cancelledLate(nawaina, { captain: other.captain, customer });
  const captain = await newCaptain(nawaina);
  await driven(nawaina, { captain, customer }, { received: 210_00 });
  expect([await balanceOf(one.captain), await balanceOf(other.captain)]).toEqual([0, 50_00]);
  expect(await owedBy(nawaina, customer)).toMatchObject({ owed: 200_00 });
});

test('AC-9 a ride that ends without being completed leaves all of them open', async () => {
  const { nawaina, balanceOf } = world;
  const { first, two } = await afterPenalty();
  const ends = [
    async () => {
      const id = await startedAfter(nawaina, two, 9);
      good(await act(nawaina, two.captain, id, 'stop', { reason: 'car_broken' }));
    },
    async () => {
      const id = await acceptedFrom(nawaina, two);
      good(await cancelShown(nawaina, two.customer, id));
    },
  ];
  for (const end of ends) {
    await end();
    await setAtWork(nawaina, two.captain, false);
    expect(await owedBy(nawaina, two.customer)).toMatchObject({
      ...{ owed: 50_00, penalties: [{ state: 'open', isCollecting: false }] },
    });
    expect(await balanceOf(first.captain)).toBe(0);
  }
});

test('AC-10 a discount of 100, a penalty of 50 and a price of 160: 110 in cash', async () => {
  const { nawaina, balanceOf, discount, costs, expectSound } = world;
  const { first, two } = await afterPenalty();
  await discountFor(two.customer, 100_00);
  const quote = good(await quoteFor(nawaina, two.customer));
  const cash = { price: 160_00, waiting: 0, discount: 100_00, penalties: 50_00, due: 110_00 };
  expect(quote.cash).toEqual(cash);
  const ride = await driven(nawaina, two, { received: 110_00 });
  expect(ride.cash).toEqual(cash);
  expect(await discountOf(nawaina, two.customer)).toBe(0);
  expect(await balanceOf(first.captain)).toBe(50_00);
  expect(await balanceOf(two.captain)).toBe(100_00 - 50_00 - 16_00);
  await expectSound();

  // A discount pays the ride, and never a penalty.
  const rich = await afterPenalty();
  await discountFor(rich.two.customer, 250_00);
  expect(good(await quoteFor(nawaina, rich.two.customer)).cash).toMatchObject({
    ...{ discount: 160_00, penalties: 50_00, due: 50_00 },
  });
  await driven(nawaina, rich.two, { received: 50_00 });
  expect(await discountOf(nawaina, rich.two.customer)).toBe(90_00);
  expect(await balanceOf(rich.first.captain)).toBe(50_00);

  /** From another captain, on a ride that collects nothing: its customer pays only the ride and too much of it. */
  async function discountFor(customer: typeof two.customer, amount: number) {
    await nawaina.query(`begin; set local session_replication_role = replica;
      update ride_penalties set state = 'objected' where customer_id = '${customer.id}' and state = 'open'; commit;`);
    await discount(customer, amount);
    await nawaina.query(`begin; set local session_replication_role = replica;
      update ride_penalties set state = 'open' where customer_id = '${customer.id}' and state = 'objected'; commit;`);
    await costs(160_00);
  }
});

test('AC-10 a complaint about too much compares with all the cash, and a report of too little without the penalties', async () => {
  const { nawaina } = world;
  const { two } = await afterPenalty();
  const id = await startedAfter(nawaina, two, 9);
  // 160, a waiting of 20 and the 50.
  expect((await rideAt(nawaina, two.captain)).cash.due).toBe(230_00);
  good(await act(nawaina, two.captain, id, 'finish', { place: THERE, received: 230_00 }));
  await setAtWork(nawaina, two.captain, false);
  expect((await complain(nawaina, two.customer, id, { paid: 230_00 })).body).toMatchObject({
    ...{ code: 'amount_not_allowed', reason: 'not_above_due' },
  });
  const complaint = await complained(nawaina, two.customer, id, { paid: 260_00 });
  expect(complaint.ride).toMatchObject({ price: 180_00, cashDue: 230_00 });
  // The team reads the parts of it.
  expect((await complaintAt(nawaina, world.support, complaint.id)).ride).toMatchObject({
    ...{ price: 180_00, waiting: 20_00, penalties: 50_00, cashDue: 230_00 },
  });
  expect((await report(nawaina, two.captain, id, 180_00)).status).toBe(400);
  good(await report(nawaina, two.captain, id, 170_00));
  // Whoever decides reads the same sum, in its parts.
  expect((await reportOf(nawaina, world.support, id)).ride).toMatchObject({
    ...{ price: 180_00, waiting: 20_00, discount: 0, cashDue: 180_00 },
  });
  // And what went on to the other captain stays no income of this one.
  const earned = good(await ask(nawaina, 'GET', 'captain/earnings?period=day', { token: two.captain.token }));
  expect(earned.received).toBe(170_00 - 50_00);
});

test('CAP-17 whoever has the cash of others past the margin gets no new ride, also in the free period', async () => {
  const { nawaina, both, costs, balanceOf } = world;
  await setTerms(nawaina, { isFree: true });
  try {
    await costs(160_00, 200_00);
    const first = await both();
    await cancelledLate(nawaina, first);
    await costs(160_00);
    const two = { captain: await newCaptain(nawaina), customer: first.customer };
    expect(await standingOf(nawaina, two.captain)).toMatchObject({ state: 'free' });
    await driven(nawaina, two);
    // Nothing for us, and 200 that belong to the other one.
    expect(await balanceOf(two.captain)).toBe(-200_00);
    expect(await standingOf(nawaina, two.captain)).toMatchObject({ state: 'paused' });
    expect(await standingOf(nawaina, first.captain)).toMatchObject({ state: 'free' });
  } finally {
    await costs(160_00);
    await setTerms(nawaina);
  }
});

test('the captain who was let down hears of the cash when it was paid, and not that a ride has begun', async () => {
  const { nawaina } = world;
  const { first, two } = await afterPenalty();
  const id = await startedAfter(nawaina, two);
  expect(await penaltiesAt(nawaina, first.captain)).toMatchObject([{ state: 'open', isCollecting: false }]);
  good(await act(nawaina, two.captain, id, 'finish', { place: THERE, received: 210_00 }));
  await setAtWork(nawaina, two.captain, false);
  expect(await penaltiesAt(nawaina, first.captain)).toMatchObject([{ state: 'paid' }]);
});

test('AC-10 getting out midway with a discount and a waiting of 20 costs 20', async () => {
  const { nawaina, owner, both, discount, costs } = world;
  const two = await both();
  await discount(two.customer, 1_000_00);
  await ratesAre(nawaina, owner, {
    opening: 50_00,
    kmInside: 100_00,
    kmOutside: 100_00,
    minute: 0,
    minimum: 10_00,
  });
  const id = await startedAfter(nawaina, two, 9);
  good(await act(nawaina, two.captain, id, 'stop', { reason: 'customer_wants_out', place: around(0) }));
  const { cash } = await rideAt(nawaina, two.captain);
  expect(cash).toMatchObject({ waiting: 20_00, discount: cash.price, due: 20_00 });
  good(await act(nawaina, two.captain, id, 'finish', { place: around(0), received: 20_00 }));
  await setAtWork(nawaina, two.captain, false);
  await costs(160_00);
});

test('INV-2 an order never collects more than its price said, and may collect less', async () => {
  const { nawaina, both } = world;
  const two = await both();
  const told = good(await quoteFor(nawaina, two.customer));
  expect(told.cash).toMatchObject({ penalties: 0, due: 160_00 });
  await cancelledLate(nawaina, two);
  expect((await order(nawaina, two.customer, told.id)).body.code).toBe('quote_expired');
  const now = good(await quoteFor(nawaina, two.customer));
  expect(now.cash).toMatchObject({ due: 210_00 });
  const ride = good(await order(nawaina, two.customer, now.id));
  expect(ride.cash).toMatchObject({ due: 210_00 });
  good(await cancel(nawaina, two.customer, String(ride.id)));
  // Nobody hears of it on another phone.
  expect((await workOf(nawaina, two.captain)).body.ride).toMatchObject({ state: 'cancelled' });
});
