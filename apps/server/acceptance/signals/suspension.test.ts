// S-027, AC-4, AC-5 and AC-6: a customer who was suspended, a phone that was lost, and who may do what. Sentence 25 of
// what the owner approved.
import { good as gave, linesOf, office } from '@nawaina/test-environment/captains';
import { casesOf } from '@nawaina/test-environment/complaints';
import { deleteAccount } from '@nawaina/test-environment/leaving';
import { ask } from '@nawaina/test-environment/phones';
import {
  act,
  type Captain,
  type Customer,
  good,
  listen,
  newCaptain,
  newCustomer,
  order,
  orderNow,
  quoteFor,
  rideIn,
  rideOf,
  setAtWork,
  signInAgain,
  THERE,
  until,
  workOf,
  works,
} from '@nawaina/test-environment/rides';
import { press } from '@nawaina/test-environment/safety';
import {
  askThem,
  closeSignal,
  customerAt,
  findCustomers,
  letItLook,
  openSignals,
  phoneLost,
  restoreCustomer,
  signalAt,
  suspendCustomer,
  suspensionAt,
  warnThem,
} from '@nawaina/test-environment/signals';
import { openAccount } from '@nawaina/test-environment/staff';
import { suspend } from '@nawaina/test-environment/working';
import { teamChatOf, writeToTeam } from '@nawaina/test-environment/writing';
import { afterAll, beforeAll, expect, test } from 'vitest';
import { type Signals, startSignals } from './world.ts';

let world: Signals;
beforeAll(async () => {
  world = await startSignals();
}, 120_000);
afterAll(() => world?.close());

const both = async (): Promise<{ captain: Captain; customer: Customer }> => ({
  captain: await newCaptain(world.nawaina),
  customer: await newCustomer(world.nawaina),
});

test('AC-4 a suspended customer cannot order, finishes the running ride, reads the reason as written, and still reaches us', async () => {
  const { nawaina, support } = world;
  const two = await both();
  const { captain, customer } = two;
  const { id, price } = await rideIn(nawaina, 'in_progress', two);
  const reason = 'لم تدفع أجرة رحلتين:\n«N-1029» و«N-1036».';
  expect((await suspendCustomer(nawaina, support, customer, reason)).status).toBe(204);
  expect(await suspensionAt(nawaina, customer)).toMatchObject({ reason });
  good(await act(nawaina, captain, id, 'finish', { place: THERE, received: price }));
  expect(good(await rideOf(nawaina, customer, id)).state).toBe('completed');

  // Also a phone that sends the order itself, past the page.
  const quote = good(await quoteFor(nawaina, customer));
  const refused = await order(nawaina, customer, quote.id);
  expect(refused).toMatchObject({ status: 403, body: { code: 'account_suspended' } });
  const rides = await nawaina.query('select id from rides where customer_id = $1', [customer.id]);
  expect(rides).toHaveLength(1);

  // Reading, writing, and the button of emergencies.
  expect((await ask(nawaina, 'GET', 'rides', { token: customer.token })).status).toBe(200);
  good(await writeToTeam(nawaina, customer, 'لماذا أوقفتم حسابي؟'));
  expect(good(await press(nawaina, customer)).id ?? 'pressed').toBeTruthy();
  const again = { ...customer, token: await signInAgain(nawaina, customer, 'customer') };
  expect(await suspensionAt(nawaina, again)).toMatchObject({ reason });

  expect((await restoreCustomer(nawaina, support, customer)).status).toBe(204);
  expect(await suspensionAt(nawaina, again)).toBeNull();
  await orderNow(nawaina, again);
  await setAtWork(nawaina, captain, false);
});

test('AC-4 past our code, the database refuses the ride of a suspended customer too', async () => {
  const { nawaina, support } = world;
  const two = await both();
  const { id } = await orderNow(nawaina, two.customer);
  good(await ask(nawaina, 'POST', `rides/${id}/cancel`, { token: two.customer.token, body: {} }));
  await suspendCustomer(nawaina, support, two.customer);
  const quote = good(await quoteFor(nawaina, two.customer));
  await expect(
    nawaina.query(
      `insert into rides (customer_id, quote_id, vehicle_type, from_place, from_name, to_place, to_name,
         search_ends_at, next_step_at)
       select customer_id, $2, vehicle_type, from_place, from_name, to_place, to_name,
         clock_timestamp() + interval '3 minutes', clock_timestamp() from rides where id = $1`,
      [id, quote.id],
    ),
  ).rejects.toThrow('account_suspended');
});

test('AC-1 whoever has deleted the account is neither asked nor suspended, and the team member stays signed in', async () => {
  const { nawaina, support } = world;
  const customer = await newCustomer(nawaina);
  await nawaina.query(
    `insert into rating_averages (person_id, average, counted, changed_on)
     values ($1, 3.9, 20, (clock_timestamp() at time zone 'Asia/Damascus')::date)`,
    [customer.id],
  );
  await letItLook(nawaina);
  await expect
    .poll(() => openSignals(nawaina, support, customer, 'average'), { timeout: 20_000 })
    .toHaveLength(1);
  const [signal] = await openSignals(nawaina, support, customer, 'average');
  const id = signal?.id ?? '';
  expect(await signalAt(nawaina, support, id)).toMatchObject({ isGone: false });
  good(await deleteAccount(nawaina, customer));
  expect(await signalAt(nawaina, support, id)).toMatchObject({ isGone: true, state: 'new' });
  const refused = { status: 409, body: { code: 'transition_refused' } };
  expect(await askThem(nawaina, support, id)).toMatchObject(refused);
  expect(await suspendCustomer(nawaina, support, customer, 'حساب مكرر', id)).toMatchObject(refused);
  expect((await closeSignal(nawaina, support, id, 'حذف حسابه')).status).toBe(200);
});

test('AC-4 the file of a customer says who suspended them, and the log keeps both ends with their reasons', async () => {
  const { nawaina, support } = world;
  const customer = await newCustomer(nawaina, 'سنمار');
  await suspendCustomer(nawaina, support, customer, 'حساب مكرر');
  expect((await findCustomers(nawaina, support, 'سنمار')).map(({ id }) => id)).toContain(customer.id);
  expect((await findCustomers(nawaina, support, customer.number)).map(({ id }) => id)).toEqual([customer.id]);
  expect(await customerAt(nawaina, support, customer)).toMatchObject({
    suspension: { reason: 'حساب مكرر', by: 'ريم الأحمد' },
  });
  // Twice is no second suspension.
  expect((await suspendCustomer(nawaina, support, customer, 'مرة ثانية')).status).toBe(409);
  await restoreCustomer(nawaina, support, customer, 'كان خطأ منا');
  expect((await customerAt(nawaina, support, customer)).suspension).toBeNull();
  const lines = (await linesOf(nawaina)).filter(({ subject }) => subject === customer.id);
  expect(lines).toHaveLength(2);
  expect(lines.map(({ staff_id }) => staff_id)).toEqual([support.id, support.id]);
  expect(JSON.stringify(lines)).toContain('كان خطأ منا');
  expect(JSON.stringify(lines)).toContain('حساب مكرر');
});

test('AC-5 «ضاع هاتفه» ends the session of either app at once, and the log says who did it', async () => {
  const { nawaina, support } = world;
  const { captain, customer } = await both();
  await works(nawaina, captain, THERE);
  const lines = [await listen(nawaina, customer), await listen(nawaina, captain)];
  for (const [side, phone, path] of [
    ['customer', customer, 'rides/current'],
    ['captain', captain, 'captain/work'],
  ] as const) {
    expect((await phoneLost(nawaina, support, side, phone)).status).toBe(204);
    const next = await ask(nawaina, 'GET', path, { token: phone.token });
    expect(next).toMatchObject({ status: 401, body: { code: 'signed_out' } });
    const [line] = (await linesOf(nawaina)).filter(({ subject }) => subject === phone.id);
    expect(line?.staff_id).toBe(support.id);
  }
  for (const line of lines) {
    await until('the end of the connection', async () => !line.isOpen());
    await line.close();
  }
  // The number still opens the account, on the next phone. Nobody drives with the lost one meanwhile.
  const next = { ...captain, token: await signInAgain(nawaina, captain, 'captain') };
  expect(good(await workOf(nawaina, next)).atWork).toBe(false);
});

test('AC-6 support suspends customers and no captain, the reviewer the other way round, and both read signals', async () => {
  const { nawaina, support, reviewer } = world;
  const { captain, customer } = await both();
  expect((await suspend(nawaina, support, captain)).status).toBe(403);
  expect((await suspendCustomer(nawaina, reviewer, customer)).status).toBe(403);
  expect(await suspensionAt(nawaina, customer)).toBeNull();
  expect((await suspend(nawaina, reviewer, captain)).status).toBe(204);
  expect((await suspendCustomer(nawaina, support, customer)).status).toBe(204);
  const accountant = await openAccount(nawaina, 'accountant', 'دعاء الشامي');
  for (const [staff, status] of [
    [support, 200],
    [reviewer, 200],
    [accountant, 403],
  ] as const) {
    expect((await office(nawaina, staff, 'GET', 'signals')).status).toBe(status);
  }
});

test('AC-1 from a signal the team asks in the conversation, warns the captain, and suspends', async () => {
  const { nawaina, support } = world;
  const { captain, customer } = await both();
  for (const { id } of [captain, customer]) {
    await nawaina.query(
      `insert into rating_averages (person_id, average, counted, changed_on) values ($1, 3.1, 25, '2026-01-01')`,
      [id],
    );
  }
  await letItLook(nawaina);
  const signalOf = async (whom: { id: string }) => {
    await expect
      .poll(() => openSignals(nawaina, support, whom, 'average'), { timeout: 20_000 })
      .toHaveLength(1);
    return (await openSignals(nawaina, support, whom, 'average'))[0]?.id ?? '';
  };
  const [ofCaptain, ofCustomer] = [await signalOf(captain), await signalOf(customer)];
  gave((await askThem(nawaina, support, ofCaptain)) as never);
  const asked = await signalAt(nawaina, support, ofCaptain);
  expect(asked.state).toBe('asked');
  // The conversation is there to be written in, and the captain has not heard anything yet.
  expect(asked.conversationId).toEqual(expect.any(String));
  expect((await teamChatOf(nawaina, captain)).messages).toEqual([]);

  const words = 'الرحلات القصيرة لها حقها أيضًا.\nكن لطيفًا مع كل زبون.';
  gave((await warnThem(nawaina, support, ofCaptain, words)) as never);
  expect((await casesOf(nawaina, captain, 'captain')).warning).toMatchObject({ words });
  expect((await signalAt(nawaina, support, ofCaptain)).state).toBe('warned');

  expect((await suspendCustomer(nawaina, support, customer, 'حساب مكرر', ofCustomer)).status).toBe(204);
  expect((await signalAt(nawaina, support, ofCustomer)).state).toBe('suspended');
});
