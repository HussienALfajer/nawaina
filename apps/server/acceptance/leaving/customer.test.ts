// S-027, AC-7, AC-8, AC-11, AC-14, AC-15 and AC-16: a customer deletes the account. Sentences 26 and 27 of what the
// owner approved.
import { randomUUID } from 'node:crypto';
import { office, WEBP } from '@nawaina/test-environment/captains';
import {
  complain,
  complained,
  discountOf,
  lose,
  refunded,
  sayFound,
} from '@nawaina/test-environment/complaints';
import {
  aPhoneId,
  booksOf,
  comesBack,
  deleteAccount,
  leavingOf,
  rowsWith,
  waysToWrite,
} from '@nawaina/test-environment/leaving';
import {
  ask,
  newCaptain as captainWith,
  codeFor,
  enter,
  inventedNumber,
} from '@nawaina/test-environment/phones';
import {
  accept,
  act,
  type Captain,
  type Customer,
  good,
  HERE,
  listen,
  newCaptain,
  newCustomer,
  north,
  order,
  orderNow,
  quoteFor,
  rideIn,
  rideOf,
  ring,
  setAtWork,
  signInAgain,
  THERE,
  until,
  works,
} from '@nawaina/test-environment/rides';
import { familySees, press, share } from '@nawaina/test-environment/safety';
import { DAY, letTheWorldAge, suspendCustomer, WHY, writtenAs } from '@nawaina/test-environment/signals';
import { rate, write, writeToTeam } from '@nawaina/test-environment/writing';
import { afterAll, beforeAll, expect, test } from 'vitest';
import { type Leaving, MARK, NAMES, startLeaving } from './world.ts';

let world: Leaving;
beforeAll(async () => {
  world = await startLeaving();
}, 120_000);
afterAll(() => world?.close());

const everythingOf = (nawaina: Leaving['nawaina'], number: string) =>
  rowsWith(nawaina, [...Object.values(NAMES), MARK, ...waysToWrite(number)]);

test('AC-7 and AC-8 nothing in the database holds the name, the number or the words of a customer who left; the rides, the captain and every sum stay', async () => {
  const { nawaina, support, expectSound } = world;
  const phoneId = aPhoneId();
  const customer = await comesBack(nawaina, inventedNumber(), { ...NAMES, birthDate: '1990-03-02' }, phoneId);
  const { token } = customer;
  const [home, alarmAt] = [north(HERE, 211), north(HERE, 317)];
  good(await ask(nawaina, 'PUT', 'me/photo', { token, body: { picture: WEBP } }));
  const place = { kind: 'other', name: `بيت ${MARK}`, place: { ...home, name: null } };
  good(await ask(nawaina, 'POST', 'me/places', { token, body: place }));

  // A ride with a note, a chat, a share, an alarm, a rating, a complaint and something forgotten.
  await world.price(100_00);
  const captain = await newCaptain(nawaina);
  await works(nawaina, captain, HERE);
  const quote = good(await quoteFor(nawaina, customer));
  const ordered = await ask(nawaina, 'POST', 'rides', { token, body: { quoteId: quote.id, note: MARK } });
  const rideId = String(good(ordered).id);
  good(await accept(nawaina, captain, (await ring(nawaina, captain)).id));
  good(await write(nawaina, customer, rideId, `أنا ${NAMES.firstName}، ${MARK}`));
  good(await write(nawaina, captain, rideId, 'أنا في الطريق'));
  const { url } = good(await share(nawaina, customer, rideId));
  good(await act(nawaina, captain, rideId, 'arrive'));
  const { code } = good(await rideOf(nawaina, customer, rideId));
  good(await act(nawaina, captain, rideId, 'start', { code }));
  await world.closedAlarm(customer, { rideId, plate: captain.plate, place: alarmAt });
  good(await act(nawaina, captain, rideId, 'finish', { place: THERE, received: 100_00 }));
  good(await rate(nawaina, customer, rideId, 5));
  const { id: complaintId } = await complained(nawaina, customer, rideId, { paid: 150_00, words: MARK });
  await refunded(nawaina, support, complaintId, 150_00);
  const { id: lostId } = good(await lose(nawaina, customer, rideId, `حقيبة ${MARK}`));
  good(await sayFound(nawaina, captain, String(lostId), false));
  good(await writeToTeam(nawaina, customer, `اسمي ${NAMES.lastName}`));
  expect((await familySees(nawaina, url)).status).toBe(200);
  // The team has a day to reach both sides of a ride (D-086).
  await letTheWorldAge(nawaina, DAY + 60);
  // A price that nobody used.
  good(await quoteFor(nawaina, customer, { from: north(HERE, 211) }));
  // The search does find what is there.
  expect((await everythingOf(nawaina, customer.number)).length).toBeGreaterThan(5);

  const before = await booksOf(nawaina);
  expect(await leavingOf(nawaina, customer)).toMatchObject({ blocked: null, discount: 50_00 });
  // The link has run out by now, so the page alone would not show that it has gone.
  const links = () => nawaina.query('select 1 from share_links where ride_id = $1', [rideId]);
  expect(await links()).toHaveLength(1);
  const connection = await listen(nawaina, customer);
  expect((await deleteAccount(nawaina, customer)).status).toBe(200);
  expect(await links()).toEqual([]);

  expect(await everythingOf(nawaina, customer.number)).toEqual([]);
  expect(await rowsWith(nawaina, [phoneId, '1990-03-02'])).toEqual([]);
  for (const somewhere of [home, alarmAt]) {
    expect(await rowsWith(nawaina, await writtenAs(nawaina, somewhere))).toEqual([]);
  }
  expect(await nawaina.query('select 1 from customer_photos where customer_id = $1', [customer.id])).toEqual(
    [],
  );
  // The signed-out phone, the closed connection and the dead link.
  await until('the end of the connection', async () => !connection.isOpen());
  await connection.close();
  expect((await familySees(nawaina, url)).status).toBe(404);

  // Of all the books only the discount has moved, to the account for lapsed ones.
  const after = await booksOf(nawaina);
  const others = (books: typeof after) =>
    books.filter(({ kind }) => kind !== 'customer_discount' && kind !== 'lapsed_discounts');
  expect(others(after)).toEqual(others(before));
  expect(after.filter(({ owner }) => owner === customer.id)).toEqual([]);
  expect(after.find(({ kind }) => kind === 'lapsed_discounts')?.amount).toBe('-5000');
  await expectSound();

  // The captain reads the ride, the receipt and the money as before.
  const rides = good(await ask(nawaina, 'GET', 'captain/rides', { token: captain.token }));
  expect(JSON.stringify(rides)).toContain('زبون سابق');
  for (const path of ['captain/work', 'captain/balance', `rides/${rideId}/messages`]) {
    expect((await ask(nawaina, 'GET', path, { token: captain.token })).status).toBe(200);
  }
  // The list shows the rides of today, and this one was moved into yesterday.
  await nawaina.query(
    `set session_replication_role = replica; update rides set created_at = clock_timestamp() where id = '${rideId}';
     reset session_replication_role`,
  );
  for (const path of ['rides', `rides/${rideId}`, 'complaints', `complaints/${complaintId}`]) {
    const page = await office(nawaina, support, 'GET', path);
    expect([path, page.status]).toEqual([path, 200]);
    expect([path, JSON.stringify(page.body).includes('زبون سابق')]).toEqual([path, true]);
  }
  await setAtWork(nawaina, captain, false);
});

test('AC-11 the discount is named, lapses with the account, and the same number starts without it', async () => {
  const { nawaina } = world;
  const customer = await newCustomer(nawaina);
  await world.discount(customer, 40_00);
  await letTheWorldAge(nawaina, DAY + 60);
  expect(await discountOf(nawaina, customer)).toBe(40_00);
  expect((await leavingOf(nawaina, customer)).discount).toBe(40_00);
  good(await deleteAccount(nawaina, customer));
  const again = await comesBack(nawaina, customer.number);
  expect(again.isNew).toBe(true);
  expect(again.id).not.toBe(customer.id);
  expect(await discountOf(nawaina, again)).toBe(0);
  expect(good(await quoteFor(nawaina, again)).discount ?? null).toBeNull();
  expect((await leavingOf(nawaina, again)).discount).toBe(0);
});

test('AC-9 a ride, an open complaint and an open alarm stand in the way, and the sheet says which', async () => {
  const { nawaina, support } = world;
  const customer = await newCustomer(nawaina);
  const refusedFor = async (reason: string) => {
    expect((await leavingOf(nawaina, customer)).blocked).toMatchObject({ reason });
    expect(await deleteAccount(nawaina, customer)).toMatchObject({
      status: 409,
      body: { code: 'deletion_blocked', reason },
    });
    expect((await ask(nawaina, 'GET', 'me', { token: customer.token })).status).toBe(200);
  };
  const searching = await orderNow(nawaina, customer);
  await refusedFor('ride');
  good(await ask(nawaina, 'POST', `rides/${searching.id}/cancel`, { token: customer.token, body: {} }));
  const captain = await newCaptain(nawaina);
  const { id, price } = await rideIn(nawaina, 'in_progress', { customer, captain });
  await refusedFor('ride');
  good(await act(nawaina, captain, id, 'finish', { place: THERE, received: price }));
  await setAtWork(nawaina, captain, false);
  const { id: alarmId } = good(await press(nawaina, customer));
  await refusedFor('alarm');
  await office(nawaina, support, 'POST', `alarms/${alarmId}/follow`, {});
  await office(nawaina, support, 'POST', `alarms/${alarmId}/close`, { reason: 'ضغط بالخطأ' });
  // One of the captain about this customer, too.
  const complaint = good(
    await complain(nawaina, captain, id, { kind: 'customer_behaviour', words: 'صرخ عليّ' }),
  );
  await refusedFor('complaint');
  await office(nawaina, support, 'POST', `complaints/${complaint.id}/close`, { reason: 'تكلمنا معه' });
  await refusedFor('recent_ride');
  await letTheWorldAge(nawaina, DAY + 60);
  expect((await leavingOf(nawaina, customer)).blocked).toBeNull();
  good(await deleteAccount(nawaina, customer));
});

test('AC-9 a ride that a captain had accepted and the customer cancelled counts for the 24 hours too', async () => {
  const { nawaina } = world;
  const [customer, captain] = [await newCustomer(nawaina), await newCaptain(nawaina)];
  const { id } = await rideIn(nawaina, 'accepted', { customer, captain });
  good(await ask(nawaina, 'POST', `rides/${id}/cancel`, { token: customer.token, body: {} }));
  await setAtWork(nawaina, captain, false);
  for (const one of [customer, captain]) {
    expect((await leavingOf(nawaina, one)).blocked).toMatchObject({
      ...{ reason: 'recent_ride', from: expect.any(String) },
    });
  }
  await letTheWorldAge(nawaina, DAY + 60);
  good(await deleteAccount(nawaina, customer));
  // The customer could have complained for seven days, so this captain waits for longer (RIDE-37).
  await letTheWorldAge(nawaina, 6 * DAY);
  good(await deleteAccount(nawaina, captain));
});

test('AC-9 whether the other side has pressed the button is not to be seen from the sheet, neither on the day of the ride nor afterwards', async () => {
  const { nawaina } = world;
  const people: { customer: Customer; captain: Captain }[] = [];
  for (const presses of [true, false]) {
    const [customer, captain, second] = [
      await newCustomer(nawaina),
      await newCaptain(nawaina),
      await newCaptain(nawaina),
    ];
    // This one gives the ride back, and somebody else drives it.
    const { id, price: first } = await rideIn(nawaina, 'accepted', { customer, captain: second });
    if (presses) good(await press(nawaina, customer, { rideId: id, plate: second.plate }));
    await works(nawaina, captain, HERE);
    good(await act(nawaina, second, id, 'withdraw', { reason: 'car_broken' }));
    await setAtWork(nawaina, second, false);
    good(await accept(nawaina, captain, (await ring(nawaina, captain)).id));
    good(await act(nawaina, captain, id, 'arrive'));
    const { code } = good(await rideOf(nawaina, customer, id));
    good(await act(nawaina, captain, id, 'start', { code }));
    good(await act(nawaina, captain, id, 'finish', { place: THERE, received: first }));
    const other = await newCustomer(nawaina);
    const { id: ride, price } = await rideIn(nawaina, 'in_progress', { customer: other, captain });
    if (presses) good(await press(nawaina, captain, { rideId: ride, plate: captain.plate }));
    good(await act(nawaina, captain, ride, 'finish', { place: THERE, received: price }));
    await setAtWork(nawaina, captain, false);
    people.push({ customer: other, captain: second });
  }
  const sheets = async () => {
    const all = [];
    for (const { customer, captain } of people) {
      for (const one of [customer, captain]) all.push((await leavingOf(nawaina, one)).blocked);
    }
    return all;
  };
  const [pressed, alsoPressed, ...quiet] = await sheets();
  for (const blocked of [pressed, alsoPressed, ...quiet]) {
    expect(blocked).toMatchObject({ reason: 'recent_ride', from: expect.any(String) });
    expect(blocked?.rideAt ?? null).toBeNull();
    const wait = new Date(String(blocked?.from)).getTime() - Date.now();
    expect(wait).toBeGreaterThan((DAY - 120) * 1_000);
    expect(wait).toBeLessThanOrEqual(DAY * 1_000);
  }
  await letTheWorldAge(nawaina, DAY + 60);
  // Both alarms are still open, and nobody hears of it.
  expect(await sheets()).toEqual([null, null, null, null]);
  for (const { customer, captain } of people) {
    good(await deleteAccount(nawaina, customer));
    good(await deleteAccount(nawaina, captain));
  }
});

test('AC-8 the captain still reads the landmark on the receipt that the customer had saved, and not what the customer called it', async () => {
  const { nawaina } = world;
  const [customer, captain] = [await newCustomer(nawaina), await newCaptain(nawaina)];
  const { token } = customer;
  const [landmark, own] = ['قرب مشفى المثال', `عند ${MARK}`];
  const place = { kind: 'other', name: own, place: { ...HERE, name: landmark } };
  good(await ask(nawaina, 'POST', 'me/places', { token, body: place }));
  await works(nawaina, captain, HERE);
  const body = { from: { ...HERE, name: landmark }, to: { ...THERE, name: own }, vehicleType: 'taxi' };
  const quote = good(await ask(nawaina, 'POST', 'quotes', { token, body }));
  const { id } = good(await order(nawaina, customer, quote.id));
  good(await accept(nawaina, captain, (await ring(nawaina, captain)).id));
  good(await act(nawaina, captain, String(id), 'arrive'));
  const { code } = good(await rideOf(nawaina, customer, id));
  good(await act(nawaina, captain, String(id), 'start', { code }));
  good(await act(nawaina, captain, String(id), 'finish', { place: THERE, received: Number(quote.price) }));
  await setAtWork(nawaina, captain, false);
  await letTheWorldAge(nawaina, DAY + 60);
  good(await deleteAccount(nawaina, customer));
  const rides = JSON.stringify(good(await ask(nawaina, 'GET', 'captain/rides', { token: captain.token })));
  expect(rides).toContain(landmark);
  expect(rides).not.toContain(MARK);
});

test('AC-9 of an order and a deletion at the same moment exactly one wins, never both', async () => {
  const { nawaina } = world;
  for (let round = 0; round < 12; round += 1) {
    const customer = await newCustomer(nawaina);
    const quote = good(await quoteFor(nawaina, customer));
    const later = (milliseconds: number) => new Promise((done) => setTimeout(done, milliseconds));
    const [ordered, deleted] = await Promise.all([
      later(round % 2 ? 0 : round).then(() => order(nawaina, customer, quote.id)),
      later(round % 2 ? round : 0).then(() => deleteAccount(nawaina, customer)),
    ]);
    const rides = await nawaina.query('select 1 from rides where customer_id = $1', [customer.id]);
    if (ordered.status === 201) {
      expect(deleted).toMatchObject({ status: 409, body: { code: 'deletion_blocked', reason: 'ride' } });
      expect(rides).toHaveLength(1);
      good(
        await ask(nawaina, 'POST', `rides/${ordered.body.id}/cancel`, { token: customer.token, body: {} }),
      );
    } else {
      expect(deleted.status).toBe(200);
      expect(ordered.status).toBeLessThan(500);
      expect(rides).toEqual([]);
    }
  }
});

test('AC-9 whichever of an order and a deletion came first, the other one waits for it and is refused', async () => {
  const { nawaina } = world;
  /** The database is slow at this one step, so that the other request surely comes in the middle of it. */
  const slowly = async (step: string, first: () => Promise<Reply>, then: () => Promise<Reply>) => {
    await nawaina.query(`create function take_time() returns trigger language plpgsql as
      $$ begin perform pg_sleep(1); return null; end $$`);
    await nawaina.query(`create trigger take_time after ${step} for each row execute function take_time()`);
    try {
      const begun = first();
      await new Promise((done) => setTimeout(done, 400));
      return await Promise.all([begun, then()]);
    } finally {
      await nawaina.query('drop function take_time cascade');
    }
  };
  type Reply = Awaited<ReturnType<typeof order>>;
  const customer = await newCustomer(nawaina);
  const quote = good(await quoteFor(nawaina, customer));
  const [ordered, refused] = await slowly(
    'insert on rides',
    () => order(nawaina, customer, quote.id),
    () => deleteAccount(nawaina, customer),
  );
  expect(ordered.status).toBe(201);
  expect(refused).toMatchObject({ status: 409, body: { code: 'deletion_blocked', reason: 'ride' } });
  good(await ask(nawaina, 'POST', `rides/${ordered.body.id}/cancel`, { token: customer.token, body: {} }));

  const again = good(await quoteFor(nawaina, customer));
  const [deleted, late] = await slowly(
    'update of gone_at on customers',
    () => deleteAccount(nawaina, customer),
    () => order(nawaina, customer, again.id),
  );
  expect(deleted.status).toBe(200);
  // The price it was ordered at has gone with the account, and whatever the phone asks next says so.
  expect([401, 404]).toContain(late.status);
  expect(await ask(nawaina, 'GET', 'me', { token: customer.token })).toMatchObject({
    ...{ status: 401, body: { code: 'signed_out', reason: 'account_deleted' } },
  });
  expect(await nawaina.query('select 1 from rides where customer_id = $1', [customer.id])).toHaveLength(1);
});

test('AC-15 a sign-in from before the deletion, sent once more, does not open the account that came after it', async () => {
  const { nawaina } = world;
  const number = inventedNumber();
  await comesBack(nawaina, number);
  const [key, code] = [randomUUID(), await codeFor(nawaina, number)];
  const signIn = { key, body: { number, app: 'customer', code } };
  const { token } = good(await ask(nawaina, 'POST', 'sign-in/sessions', signIn));
  good(await deleteAccount(nawaina, { token: String(token) }));
  const back = await comesBack(nawaina, number);
  expect(back.isNew).toBe(true);
  expect((await ask(nawaina, 'POST', 'sign-in/sessions', signIn)).status).toBe(401);
  expect((await ask(nawaina, 'GET', 'me', { token: back.token })).status).toBe(200);
});

test('AC-7 a request that is on its way when the account goes writes nothing about its person any more', async () => {
  const { nawaina } = world;
  const customer = await comesBack(nawaina, inventedNumber(), NAMES);
  const { token } = customer;
  const place = { kind: 'home', name: null, place: { ...HERE, name: MARK } };
  const change = { ...NAMES, gender: 'man', birthDate: null };
  const answers = await Promise.all([
    ...Array.from({ length: 5 }, () => ask(nawaina, 'POST', 'me/places', { token, body: place })),
    ...Array.from({ length: 5 }, () => writeToTeam(nawaina, customer, MARK)),
    ...Array.from({ length: 5 }, () => ask(nawaina, 'PUT', 'me', { token, body: change })),
    deleteAccount(nawaina, customer),
    ...Array.from({ length: 5 }, () => ask(nawaina, 'PUT', 'me', { token, body: change })),
    ...Array.from({ length: 5 }, () => quoteFor(nawaina, customer)),
  ]);
  expect(answers.filter(({ status }) => status >= 500)).toEqual([]);
  expect(await everythingOf(nawaina, customer.number)).toEqual([]);
});

test('AC-14 one number as customer and as captain: deleting one leaves the other as it was', async () => {
  const { nawaina } = world;
  const number = inventedNumber();
  await captainWith(nawaina, number, 'سامر الأحمد');
  const entered = good(await enter(nawaina, number, await codeFor(nawaina, number, 'captain'), 'captain'));
  const customer = await comesBack(nawaina, number, NAMES);
  good(await deleteAccount(nawaina, customer));
  expect(good(await ask(nawaina, 'GET', 'me', { token: String(entered.token) }))).toEqual({
    ...{ firstName: 'سامر', lastName: 'الأحمد', number },
  });
  expect(await rowsWith(nawaina, Object.values(NAMES))).toEqual([]);
});

test('AC-15 sent again, with the same key or another one, the phone reads that the account is gone', async () => {
  const { nawaina } = world;
  const customer = await newCustomer(nawaina);
  const key = randomUUID();
  const answers = await Promise.all(
    Array.from({ length: 8 }, (_, index) => deleteAccount(nawaina, customer, index % 2 ? key : undefined)),
  );
  expect(answers.filter(({ status }) => status === 200).length).toBeGreaterThan(0);
  const gone = { status: 401, body: { code: 'signed_out', reason: 'account_deleted' } };
  for (const answer of answers.filter(({ status }) => status !== 200)) expect(answer).toMatchObject(gone);
  for (const again of [key, randomUUID()]) {
    expect(await deleteAccount(nawaina, customer, again)).toMatchObject(gone);
  }
  expect(await ask(nawaina, 'GET', 'rides/current', { token: customer.token })).toMatchObject(gone);
});

test('AC-15 a deletion that breaks off halfway has done nothing, and the next one does everything', async () => {
  const { nawaina } = world;
  const customer = await comesBack(nawaina, inventedNumber(), NAMES);
  const { token } = customer;
  const place = { kind: 'home', name: null, place: { ...HERE, name: null } };
  good(await ask(nawaina, 'POST', 'me/places', { token, body: place }));
  // The database stops at the last table that it empties, as if it had no room left.
  await nawaina.query(`create function no_room() returns trigger language plpgsql as
    $$ begin raise exception 'no room'; end $$`);
  await nawaina.query(
    `create trigger no_room before update on phone_sessions for each row execute function no_room()`,
  );
  try {
    expect((await deleteAccount(nawaina, customer)).status).toBeGreaterThanOrEqual(500);
  } finally {
    await nawaina.query('drop function no_room cascade');
  }
  expect(good(await ask(nawaina, 'GET', 'me/about', { token }))).toMatchObject({
    ...NAMES,
    ...{ number: customer.number, places: [{ kind: 'home' }] },
  });
  expect((await deleteAccount(nawaina, customer)).status).toBe(200);
  expect(await everythingOf(nawaina, customer.number)).toEqual([]);
});

test('AC-14 on another phone nobody is signed in any more either, and the number is free for a new account', async () => {
  const { nawaina } = world;
  const customer = await newCustomer(nawaina);
  const second = { ...customer, token: await signInAgain(nawaina, customer, 'customer') };
  good(await deleteAccount(nawaina, second));
  for (const { token } of [customer, second]) {
    expect((await ask(nawaina, 'GET', 'me', { token })).status).toBe(401);
  }
  expect((await comesBack(nawaina, customer.number)).isNew).toBe(true);
});

test('AC-16 whoever agreed to an older text is asked once, and the answer is kept beside the first one', async () => {
  const { nawaina } = world;
  // With the version of the first app.
  const customer = await newCustomer(nawaina);
  const consent = async () =>
    good(await ask(nawaina, 'GET', 'me/consent', { token: customer.token })) as {
      agreed: string;
      current: string;
    };
  const { agreed, current } = await consent();
  expect(agreed).toBe('2026-12-26');
  expect(current > agreed).toBe(true);
  const agree = (version: string) =>
    ask(nawaina, 'POST', 'me/consent', { token: customer.token, body: { version } });
  good(await agree(current));
  good(await agree(current));
  expect(await consent()).toMatchObject({ agreed: current, current });
  const kept = await nawaina.query<{ version: string }>(
    'select version from consents where customer_id = $1 order by version',
    [customer.id],
  );
  expect(kept.map(({ version }) => version)).toEqual(['2026-12-26', current]);
  expect((await agree('1999-01-01')).status).toBe(400);
});

test('D-066 the number itself is gone from the list of the codes after two days', async () => {
  const { nawaina, support } = world;
  const customer = await newCustomer(nawaina);
  await suspendCustomer(nawaina, support, customer, WHY);
  good(await deleteAccount(nawaina, customer));
  await letTheWorldAge(nawaina, 3 * DAY);
  await nawaina.stopServer();
  await nawaina.startServer({ development: true, codes: 'terminal' });
  const inCodes = async () => {
    const lists = await nawaina.query<{ name: string }>(
      `select tablename as name from pg_tables where schemaname = 'public' and tablename like 'sign_in_%'`,
    );
    const counts = await Promise.all(
      lists.map(({ name }) =>
        nawaina.query(`select 1 from "${name}" t where position($1 in to_jsonb(t)::text) > 0`, [
          customer.number.slice(1),
        ]),
      ),
    );
    return counts.flat().length;
  };
  // Another code is asked for: whoever comes next sweeps the old ones away.
  await codeFor(nawaina, inventedNumber());
  await expect.poll(inCodes, { timeout: 20_000 }).toBe(0);
});
