// S-026, AC-2 and AC-3: what a discount does to the next ride. Sentences 18, 19 and 21 of what the owner approved.
import { randomUUID } from 'node:crypto';
import { office } from '@nawaina/test-environment/captains';
import {
  type Commission,
  offered,
  ratesAre,
  takeAndStart,
  takenFor,
} from '@nawaina/test-environment/commission';
import {
  casesOf,
  complain,
  complained,
  type Discount,
  discountOf,
  listedCase,
  refunded,
  takeBack,
} from '@nawaina/test-environment/complaints';
import { accountOf, decisionsOf, report, statementOf } from '@nawaina/test-environment/corrections';
import { ask } from '@nawaina/test-environment/phones';
import {
  accept,
  act,
  answerOf,
  around,
  type Captain,
  type Customer,
  cancel,
  FURTHER,
  good,
  HERE,
  type Json,
  letTimePass,
  newCustomer,
  order,
  orderNow,
  quoteFor,
  rideIn,
  rideOf,
  ring,
  setAtWork,
  THERE,
  workOf,
  works,
} from '@nawaina/test-environment/rides';
import { afterAll, beforeAll, expect, test } from 'vitest';
import { codeOf } from '../money/world.ts';
import { type Complaints, startComplaints } from './world.ts';

let world: Complaints;
beforeAll(async () => {
  world = await startComplaints();
}, 120_000);
afterAll(() => world?.close());

type Two = { captain: Captain; customer: Customer };
/** By the kilometre, so that another way costs something else. */
const BY_KM = { opening: 50_00, kmInside: 100_00, kmOutside: 100_00, minute: 0, minimum: 10_00 };
const of = async (ride: Promise<Json> | Json) => (await ride).discount as Discount | null;
const entriesOf = (rideId: string) =>
  world.nawaina.query<{ kind: string; amount: string }>(
    `select e.kind, l.amount::text as amount from ledger_entries e join ledger_lines l on l.entry_id = e.id
       join ledger_accounts a on a.id = l.account_id
     where e.source_id = $1 and a.kind = 'captain_balance' order by e.kind`,
    [rideId],
  );
/** A new customer with so much, and a captain who has nothing to do with it. */
async function withDiscount(amount: number): Promise<Two> {
  const both = await world.both();
  await world.discount(both.customer, amount);
  return both;
}
/** The offer of a ride at the same price without a discount. Nobody drives it. */
async function offerWithout() {
  const { nawaina } = world;
  const others = await world.both();
  const { rideId, offer } = await offered(nawaina, others);
  good(await cancel(nawaina, others.customer, rideId));
  await setAtWork(nawaina, others.captain, false);
  return offer;
}
async function underWay(both: Two) {
  const found = await offered(world.nawaina, both);
  await takeAndStart(world.nawaina, both, found);
  return { ...both, id: found.rideId, offer: found.offer };
}

test('AC-2 MON-20 a discount of 50 and a ride of 160: 110 in cash, 50 to the captain, and the commission of 160', async () => {
  const { nawaina, balanceOf, expectSound } = world;
  const both = await withDiscount(50_00);
  const { captain, customer } = both;
  await world.price(160_00);
  const plain = await offerWithout();
  // Said before the order, on the order, in the offer, on the way and afterwards.
  const quote = good(await quoteFor(nawaina, customer));
  expect(quote).toMatchObject({ price: 160_00, discount: { used: 50_00, cash: 110_00, left: 0 } });
  const { rideId, offer } = await offered(nawaina, both);
  expect(offer).toMatchObject({
    ...{ price: 160_00, discount: { used: 50_00, cash: 110_00 } },
    ...{ commission: { amount: 16_00 }, customer: { firstName: 'خالد' } },
  });
  // What it needs to decide stands there as on every other offer.
  for (const key of Object.keys(plain)) expect(offer, key).toHaveProperty(key);

  await takeAndStart(nawaina, both, { rideId, offer });
  for (const ride of [
    good(await rideOf(nawaina, customer, rideId)),
    (await workOf(nawaina, captain)).body.ride,
  ]) {
    expect(ride).toMatchObject({ price: 160_00, discount: { used: 50_00, cash: 110_00 } });
  }
  expect(await balanceOf(captain)).toBe(0);
  good(await act(nawaina, captain, rideId, 'finish', { place: THERE, received: 110_00 }));
  expect(await balanceOf(captain)).toBe(50_00 - 16_00);
  expect(await entriesOf(rideId)).toEqual([
    { kind: 'commission', amount: '1600' },
    { kind: 'discount_used', amount: '-5000' },
  ]);
  expect(await discountOf(nawaina, customer)).toBe(0);
  for (const [phone, app] of [
    [customer, 'customer'],
    [captain, 'captain'],
  ] as const) {
    expect(await listedCase(nawaina, phone, app, rideId)).toMatchObject({
      ...{ price: 160_00, received: 110_00, discount: { used: 50_00, cash: 110_00 } },
    });
  }
  const { lines } = await statementOf(nawaina, captain);
  expect(lines.map(({ kind, amount }) => [kind, amount]).sort()).toEqual([
    ['commission', -16_00],
    ['discount', 50_00],
  ]);
  // What the customer has left is told to the customer alone.
  for (const seen of [offer, (await workOf(nawaina, captain)).body.ride as Json]) {
    expect(seen.discount).not.toHaveProperty('left');
  }
  await expectSound();
});

test('AC-2 when one of them cannot be saved, none is: neither the end, nor the cash, nor both postings', async () => {
  const { nawaina, balanceOf } = world;
  const both = await withDiscount(50_00);
  await world.price(160_00);
  const { id } = await underWay(both);
  const rowOf = () => nawaina.query('select state, received from rides where id = $1', [id]);
  const key = randomUUID();
  const finish = () => act(nawaina, both.captain, id, 'finish', { place: THERE, received: 110_00, key });
  for (const kind of ['commission_earned', 'customer_discount']) {
    // The hand of somebody who pulls the plug between them.
    await nawaina.query(`
      create function break_it() returns trigger language plpgsql as $$ begin
        if exists (select from ledger_accounts where id = new.account_id and kind = '${kind}') then
          raise 'broken by a test'; end if; return new; end $$;
      create trigger break_it before insert on ledger_lines for each row execute function break_it()`);
    try {
      expect((await finish()).status, kind).toBeGreaterThanOrEqual(500);
      expect(await rowOf()).toEqual([{ state: 'in_progress', received: null }]);
      expect(await entriesOf(id)).toEqual([]);
      expect(await discountOf(nawaina, both.customer)).toBe(50_00);
    } finally {
      await nawaina.query('drop trigger break_it on ledger_lines; drop function break_it()');
    }
  }
  good(await finish());
  expect(await balanceOf(both.captain)).toBe(34_00);
  expect(await discountOf(nawaina, both.customer)).toBe(0);
  await setAtWork(nawaina, both.captain, false);
});

test('AC-2 the database refuses a completed ride whose discount was not posted, and a second or another posting', async () => {
  const { nawaina } = world;
  const both = await withDiscount(50_00);
  await world.price(160_00);
  const { id } = await underWay(both);
  const post = (amount: number, ride: string) =>
    nawaina.query('select post_ledger_entry($1::jsonb)', [
      JSON.stringify({
        ...{ idempotency_key: randomUUID(), position: 1, kind: 'discount_used', source_type: 'ride' },
        ...{ source_id: ride, maker_type: 'system', used_values: {} },
        lines: [
          { kind: 'customer_discount', owner_id: both.customer.id, amount, currency: 'SYP' },
          { kind: 'captain_balance', owner_id: both.captain.id, amount: -amount, currency: 'SYP' },
        ],
      }),
    ]);
  expect(await codeOf(post(50_00, id))).toMatch(/^23/);
  good(await act(nawaina, both.captain, id, 'finish', { place: THERE, received: 110_00 }));
  for (const amount of [50_00, 10_00]) {
    expect(await codeOf(post(amount, id))).not.toBe('nothing refused it');
  }
  for (const change of ['fixed = fixed + 1000', 'used = used - 1000', 'used = null']) {
    expect(
      await codeOf(nawaina.query(`update ride_discounts set ${change} where ride_id = '${id}'`)),
      change,
    ).not.toBe('nothing refused it');
  }
  expect(await discountOf(nawaina, both.customer)).toBe(0);
  await setAtWork(nawaina, both.captain, false);
});

test('AC-2 a ride that ended without internet and arrives five times uses the discount once', async () => {
  const { nawaina, balanceOf, expectSound } = world;
  const both = await withDiscount(50_00);
  await world.price(160_00);
  const { id } = await underWay(both);
  await letTimePass(nawaina, id, 1_800);
  const how = {
    ...{ place: THERE, received: 110_00, key: randomUUID() },
    happenedAt: new Date(Date.now() - 600_000).toISOString(),
  };
  const send = () => act(nawaina, both.captain, id, 'finish', how);
  const answers = [await send(), ...(await Promise.all([send(), send(), send()])), await send()];
  for (const answer of answers) expect(answer).toEqual(answers[0]);
  expect(good(answers[0] as never)).toMatchObject({ discount: { used: 50_00, cash: 110_00 } });
  expect(await balanceOf(both.captain)).toBe(34_00);
  expect(await entriesOf(id)).toHaveLength(2);
  await setAtWork(nawaina, both.captain, false);
  await expectSound();
});

test('AC-3 a discount of 250 and a ride of 160: nothing in cash, and 90 for the ride after it', async () => {
  const { nawaina, balanceOf } = world;
  const both = await withDiscount(250_00);
  await world.price(160_00);
  const quote = good(await quoteFor(nawaina, both.customer));
  expect(await of(quote)).toEqual({ used: 160_00, cash: 0, left: 90_00 });
  const { id, offer } = await underWay(both);
  expect(await of(offer)).toMatchObject({ used: 160_00, cash: 0 });
  good(await act(nawaina, both.captain, id, 'finish', { place: THERE, received: 0 }));
  expect(await balanceOf(both.captain)).toBe(160_00 - 16_00);
  expect(await discountOf(nawaina, both.customer)).toBe(90_00);
  expect(await of(good(await rideOf(nawaina, both.customer, id)))).toEqual({
    ...{ used: 160_00, cash: 0, left: 90_00 },
  });
  // Nothing was due, so nothing can be missing.
  expect((await report(nawaina, both.captain, id, 0)).status).toBeGreaterThanOrEqual(400);
  await setAtWork(nawaina, both.captain, false);
  // On the next one the 90 that are left.
  expect(await of(good(await quoteFor(nawaina, both.customer)))).toEqual({
    ...{ used: 90_00, cash: 70_00, left: 0 },
  });
});

test('AC-3 a cancelled ride, one that broke down and one without a customer use nothing', async () => {
  const { nawaina, balanceOf } = world;
  const both = await withDiscount(50_00);
  await world.price(160_00);
  const { captain, customer } = both;
  const ends: Record<string, () => Promise<unknown>> = {
    cancelled: async () => {
      const { rideId, offer } = await offered(nawaina, both);
      good(await accept(nawaina, captain, offer.id));
      return good(await cancel(nawaina, customer, rideId));
    },
    'broken down': async () => {
      const { id } = await underWay(both);
      return good(await act(nawaina, captain, id, 'stop', { reason: 'car_broken' }));
    },
    'no show': async () => {
      const { rideId, offer } = await offered(nawaina, both);
      good(await accept(nawaina, captain, offer.id));
      good(await act(nawaina, captain, rideId, 'arrive'));
      await letTimePass(nawaina, rideId, 1_200);
      return good(await act(nawaina, captain, rideId, 'no-show'));
    },
  };
  for (const [name, end] of Object.entries(ends)) {
    await end();
    expect(await discountOf(nawaina, customer), name).toBe(50_00);
    expect(await balanceOf(captain), name).toBe(0);
    await setAtWork(nawaina, captain, false);
    expect(await of(good(await quoteFor(nawaina, customer))), name).toMatchObject({ used: 50_00 });
  }
});

test('AC-3 a price that rises on the way takes no more of it, and one that falls below it takes less', async () => {
  const { nawaina, owner, balanceOf } = world;
  const rising = await withDiscount(250_00);
  await ratesAre(nawaina, owner, BY_KM);
  const { id, price } = await rideIn(nawaina, 'accepted', rising);
  expect(price).toBeLessThan(250_00);
  const quote = good(
    await ask(nawaina, 'POST', `rides/${id}/destination`, {
      ...{ token: rising.customer.token, body: { to: FURTHER } },
    }),
  );
  const dearer = Number(quote.price);
  expect(dearer).toBeGreaterThan(price);
  expect(await of(quote)).toMatchObject({ used: price, cash: dearer - price });
  const answer = { question: 'new_destination', quoteId: quote.id, answer: 'yes' } as const;
  good(await answerOf(nawaina, rising.customer, id, answer));
  expect(await of(good(await workOf(nawaina, rising.captain)).ride as Json)).toMatchObject({
    ...{ used: price, cash: dearer - price },
  });
  good(await act(nawaina, rising.captain, id, 'arrive'));
  const { code } = good(await rideOf(nawaina, rising.customer, id));
  good(await act(nawaina, rising.captain, id, 'start', { code }));
  good(await act(nawaina, rising.captain, id, 'finish', { place: FURTHER, received: dearer - price }));
  expect(await discountOf(nawaina, rising.customer)).toBe(250_00 - price);
  await setAtWork(nawaina, rising.captain, false);

  const falling = await withDiscount(200_00);
  await ratesAre(nawaina, owner, BY_KM);
  const ride = await rideIn(nawaina, 'in_progress', falling, { to: FURTHER });
  const place = around(0);
  good(await act(nawaina, falling.captain, ride.id, 'stop', { reason: 'customer_wants_out', place }));
  const stopped = good(await workOf(nawaina, falling.captain)).ride as Json & { price: number };
  expect(stopped.price).toBeLessThan(200_00);
  expect(await of(stopped)).toMatchObject({ used: stopped.price, cash: 0 });
  const before = await balanceOf(falling.captain);
  good(await act(nawaina, falling.captain, ride.id, 'finish', { place, received: 0 }));
  expect(await discountOf(nawaina, falling.customer)).toBe(200_00 - stopped.price);
  const { amount } = await takenFor(nawaina, ride.id);
  expect(await balanceOf(falling.captain)).toBe(before + stopped.price - amount);
  await setAtWork(nawaina, falling.captain, false);
});

test('AC-5 a refund whose discount is fixed on a running ride is not taken back, and the ride ends as it said', async () => {
  const { nawaina, support, balanceOf } = world;
  const both = await world.both();
  const { complaintId, captain } = await world.discount(both.customer, 50_00);
  await world.price(160_00);
  const at = await balanceOf(captain);
  const { id } = await underWay(both);
  const [refusal] = await Promise.all([
    takeBack(nawaina, support, complaintId),
    takeBack(nawaina, support, complaintId),
  ]);
  expect(refusal?.status).toBe(409);
  good(await act(nawaina, both.captain, id, 'finish', { place: THERE, received: 110_00 }));
  expect(await balanceOf(both.captain)).toBe(34_00);
  expect(await balanceOf(captain)).toBe(at);
  await setAtWork(nawaina, both.captain, false);
});

test('AC-5 INV-2 whoever read 110 in cash never owes 160: without the discount the order is refused, and a new price says it', async () => {
  const { nawaina, support, balanceOf } = world;
  const both = await world.both();
  const { complaintId, captain } = await world.discount(both.customer, 50_00);
  const at = await balanceOf(captain);
  await world.price(160_00);
  const told = good(await quoteFor(nawaina, both.customer));
  expect(await of(told)).toMatchObject({ used: 50_00, cash: 110_00 });
  good(await takeBack(nawaina, support, complaintId));
  expect(await balanceOf(captain)).toBe(at + 50_00);
  for (let time = 1; time <= 2; time += 1) {
    expect((await order(nawaina, both.customer, told.id)).body.code).toBe('quote_expired');
  }
  const now = good(await ask(nawaina, 'GET', 'rides/current', { token: both.customer.token }));
  // The ride of before, and none that was ordered by mistake.
  expect(now).toMatchObject({ ride: { state: 'completed' }, discount: 0 });
  const dearer = good(await quoteFor(nawaina, both.customer));
  expect([dearer.price, await of(dearer)]).toEqual([160_00, null]);
  const ride = good(await order(nawaina, both.customer, dearer.id));
  expect(await of(ride)).toBeNull();
  good(await cancel(nawaina, both.customer, String(ride.id)));

  // More than was told is no reason to refuse: it only gets cheaper.
  const lucky = await world.both();
  await world.price(160_00);
  const before = good(await quoteFor(nawaina, lucky.customer));
  expect(await of(before)).toBeNull();
  await world.discount(lucky.customer, 50_00);
  const cheaper = good(await order(nawaina, lucky.customer, before.id));
  expect(await of(cheaper)).toMatchObject({ used: 50_00, cash: 110_00 });
  good(await cancel(nawaina, lucky.customer, String(cheaper.id)));
});

test('AC-5 an order and the taking back at the same moment: the ride has it or the captain, never both', async () => {
  const { nawaina, support } = world;
  for (let round = 1; round <= 8; round += 1) {
    const both = await world.both();
    const { complaintId } = await world.discount(both.customer, 50_00);
    await world.price(160_00);
    await works(nawaina, both.captain, HERE);
    const told = good(await quoteFor(nawaina, both.customer));
    expect(await of(told)).toMatchObject({ used: 50_00 });
    const [answer, back] = await Promise.all([
      order(nawaina, both.customer, told.id),
      takeBack(nawaina, support, complaintId),
    ]);
    // One of the two, and whoever ordered owes what the price said.
    expect([answer.status, back.status].filter((status) => status < 300)).toHaveLength(1);
    const isBack = back.status < 300;
    expect((isBack ? answer : back).body.code).toBe(isBack ? 'quote_expired' : 'discount_in_use');
    const ride = isBack ? await orderNow(nawaina, both.customer) : (answer.body as Json & { id: string });
    const shown = await of(good(await rideOf(nawaina, both.customer, ride.id)));
    expect(shown?.used ?? 0).toBe(isBack ? 0 : 50_00);
    good(await accept(nawaina, both.captain, (await ring(nawaina, both.captain)).id));
    good(await act(nawaina, both.captain, ride.id, 'arrive'));
    const { code } = good(await rideOf(nawaina, both.customer, ride.id));
    good(await act(nawaina, both.captain, ride.id, 'start', { code }));
    const received = isBack ? 160_00 : 110_00;
    good(await act(nawaina, both.captain, ride.id, 'finish', { place: THERE, received }));
    expect(await discountOf(nawaina, both.customer)).toBe(0);
    await setAtWork(nawaina, both.captain, false);
  }
  await world.expectSound();
}, 120_000);

test('AC-6 160 taken although 110 were due gives 50 back, and cash for a ride that broke down gives back all of it', async () => {
  const { nawaina, support } = world;
  const both = await withDiscount(50_00);
  const { rideId } = await world.ride(160_00, 110_00, both);
  expect((await complain(nawaina, both.customer, rideId, { paid: 110_00 })).body.code).toBe(
    'amount_not_allowed',
  );
  const first = await complained(nawaina, both.customer, rideId, { paid: 160_00 });
  expect(first.ride).toMatchObject({ price: 160_00, cashDue: 110_00 });
  await refunded(nawaina, support, first.id, 160_00);
  expect(await discountOf(nawaina, both.customer)).toBe(50_00);

  const two = { captain: both.captain, customer: await newCustomer(nawaina) };
  const { id } = await underWay(two);
  good(await act(nawaina, two.captain, id, 'stop', { reason: 'car_broken' }));
  await setAtWork(nawaina, two.captain, false);
  const second = await complained(nawaina, two.customer, id, { paid: 160_00 });
  expect(second.ride.cashDue).toBe(0);
  // 160 beside the 50 of before on one day.
  await refunded(nawaina, world.owner, second.id, 160_00);
  expect(await discountOf(nawaina, two.customer)).toBe(160_00);
});

test('AC-2 MON-19 paid less than the cash that was due can be reported, and what was due cannot', async () => {
  const { nawaina } = world;
  const both = await withDiscount(50_00);
  const { rideId } = await world.ride(160_00, 110_00, both);
  expect((await report(nawaina, both.captain, rideId, 110_00)).status).toBeGreaterThanOrEqual(400);
  good(await report(nawaina, both.captain, rideId, 100_00));
  // Whoever decides asks the customer about 10, and not about 60.
  const { reports } = await decisionsOf(nawaina, world.owner);
  expect(reports.find(({ ride }) => ride.id === rideId)).toMatchObject({
    amount: 100_00,
    ride: { price: 160_00, discount: 50_00, cashDue: 110_00 },
  });
  expect(good(await office(nawaina, world.owner, 'GET', `rides/${rideId}`))).toMatchObject({
    ...{ price: 160_00, discount: 50_00, received: 110_00 },
  });
});

test('AC-5 CAP-25 what a captain gets for a discount can be paid out at the office, because it was cash', async () => {
  const { nawaina, accountant } = world;
  const both = await withDiscount(150_00);
  await world.ride(160_00, 10_00, both);
  const { refund, balance } = await accountOf(nawaina, accountant, both.captain);
  // In whole notes of 10.
  expect([balance, refund.most]).toEqual([134_00, 130_00]);
});

test('the app of a customer without a discount reads none, and with one what it is worth', async () => {
  const { nawaina } = world;
  const both = await world.both();
  await world.price(160_00);
  expect(await of(good(await quoteFor(nawaina, both.customer)))).toBeNull();
  const now = async () => good(await ask(nawaina, 'GET', 'rides/current', { token: both.customer.token }));
  expect(await now()).toMatchObject({ discount: 0 });
  await world.discount(both.customer, 50_00);
  expect(await now()).toMatchObject({ discount: 50_00 });
  expect((await casesOf(nawaina, both.customer, 'customer')).closed).toHaveLength(1);
  // The ride before cost something else.
  await world.price(160_00);
  const { commission } = (await offered(nawaina, both)).offer as { commission: Commission };
  expect(commission.amount).toBe(16_00);
});
