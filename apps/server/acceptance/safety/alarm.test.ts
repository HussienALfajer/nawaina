// S-023, AC-4 to AC-10: the emergency button, and at whom it rings. Sentences 4 to 9 of what the owner approved.
import { randomUUID } from 'node:crypto';
import { ask } from '@nawaina/test-environment/phones';
import {
  accept,
  act,
  around,
  type Captain,
  type Customer,
  clearStreets,
  good,
  HERE,
  type Json,
  listen,
  newCaptain,
  newCustomer,
  rideIn,
  rideOf,
  ring,
  sendPosition,
  setAtWork,
  sleep,
  until,
  workOf,
  works,
} from '@nawaina/test-environment/rides';
import {
  alarmOf,
  letAlarmAge,
  letPanelsAge,
  moveTo,
  newsOf,
  type OpenPanel,
  openPanel,
  panel,
  panelSays,
  press,
  putOnDuty,
  quiet,
  ringsAt,
  sayFine,
  setPolicePhone,
} from '@nawaina/test-environment/safety';
import { openAccount, type Staff, send } from '@nawaina/test-environment/staff';
import { suspend } from '@nawaina/test-environment/working';
import { afterAll, afterEach, beforeAll, beforeEach, expect, test } from 'vitest';
import { type Rides, startRides } from '../rides/world.ts';

let world: Rides;
let customer: Customer;
let captain: Captain;
let reem: Staff;
let huda: Staff;
let accountant: Staff;
const panels: OpenPanel[] = [];
beforeAll(async () => {
  world = await startRides();
  const { nawaina, owner } = world;
  [customer, captain] = await Promise.all([newCustomer(nawaina), newCaptain(nawaina)]);
  reem = await openAccount(nawaina, 'support', 'ريم المجرّبة');
  huda = await openAccount(nawaina, 'phoneAgent', 'هدى المجرّبة');
  accountant = await openAccount(nawaina, 'accountant', 'دعاء المجرّبة');
  await setPolicePhone(nawaina, owner);
});
afterAll(() => world?.close());
beforeEach(async () => {
  await quiet(world.nawaina);
  await clearStreets(world.nawaina);
});
afterEach(() => {
  for (const one of panels.splice(0)) one.vanish();
});

async function opens(staff: Staff, options?: { hasSound: boolean }): Promise<OpenPanel> {
  const one = openPanel(world.nawaina, staff, options);
  panels.push(one);
  await one.ready;
  return one;
}
const pressed = async (options?: Parameters<typeof press>[2]) =>
  good(await press(world.nawaina, customer, options)) as Json & { id: string };
/** Longer than a server needs to notice, on a slow computer. */
const rung = (staff: Staff, id: unknown) =>
  until(`an alarm at ${staff.name}`, () => ringsAt(world.nawaina, staff, id), 8_000);
let startedAt = 0;
/** After a start the server waits 15 seconds for the panels to come back. Before that it takes no alarm from anybody. */
const judgesFollowers = () => sleep(startedAt + 16_000 - Date.now());
const eventsOf = (id: unknown) =>
  world.nawaina.query<{ kind: string; staff_id: string | null; details: Json }>(
    'select kind, staff_id, details from alarm_events where alarm_id = $1 order by id',
    [id],
  );

test('AC-4 an alarm that is sent again and again arrives once, with the time of the press', async () => {
  const { nawaina } = world;
  const key = randomUUID();
  const place = around(1);
  const answers = await Promise.all(
    Array.from({ length: 5 }, () => press(nawaina, customer, { key, place })),
  );
  expect(answers.map(({ status }) => status)).toEqual([201, 201, 201, 201, 201]);
  const late = good(await press(nawaina, captain, { ago: 600 }));
  const [mine] = await nawaina.query<{ count: string }>(
    'select count(*) from alarms where customer_id = $1',
    [customer.id],
  );
  expect(mine?.count).toBe('1');
  const page = await panel(nawaina, reem, 'GET', `alarms/${late.id}`);
  const wait = new Date(String(page.receivedAt)).getTime() - new Date(String(page.pressedAt)).getTime();
  expect(Math.abs(wait - 600_000)).toBeLessThan(5_000);
});

test('AC-4 the same press, sent after the alarm was closed, opens no other one', async () => {
  const { nawaina } = world;
  const key = randomUUID();
  const body = { rideId: null, place: HERE, accuracy: 8, noPlace: null };
  const sent = { ...body, pressedAt: new Date().toISOString(), sentAt: new Date().toISOString() };
  const first = good(await ask(nawaina, 'POST', 'alarms', { token: customer.token, body: sent, key }));
  await panel(nawaina, reem, 'POST', `alarms/${first.id}/follow`, {});
  await panel(nawaina, reem, 'POST', `alarms/${first.id}/close`, { reason: 'ضغط بالخطأ' });
  // The answer was lost, and the phone sends it again with the time of now.
  const again = { ...sent, sentAt: new Date(Date.now() + 5_000).toISOString() };
  const second = good(await ask(nawaina, 'POST', 'alarms', { token: customer.token, body: again, key }));
  expect(second).toMatchObject({ id: first.id, state: 'closed' });
});

test('AC-5 it rings at the person on duty, and after 60 seconds at everybody who may follow and the owner', async () => {
  const { nawaina, owner } = world;
  await putOnDuty(nawaina, owner, reem);
  await opens(reem);
  await opens(huda);
  const { id } = await pressed();
  expect(await ringsAt(nawaina, reem, id)).toBe(true);
  expect(await ringsAt(nawaina, huda, id)).toBe(false);
  expect(await ringsAt(nawaina, owner, id)).toBe(false);
  await letAlarmAge(nawaina, id, 50);
  await sleep(2_500);
  expect(await ringsAt(nawaina, huda, id)).toBe(false);
  await letAlarmAge(nawaina, id, 9);
  await rung(huda, id);
  await rung(owner, id);
  expect(await ringsAt(nawaina, reem, id)).toBe(true);
  // Whoever may not follow hears nothing at all.
  expect((await panelSays(nawaina, accountant, 'GET', 'alarms/news')).status).toBe(403);
  expect((await alarmOf(nawaina, customer)) ?? {}).toMatchObject({ state: 'ringing', isAtEverybody: true });
});

test.each([
  ['nobody is on duty', async () => {}],
  ['the panel of whoever is on duty is closed', async () => putOnDuty(world.nawaina, world.owner, reem)],
  [
    'the panel of whoever is on duty makes no sound',
    async () => {
      await putOnDuty(world.nawaina, world.owner, reem);
      await opens(reem, { hasSound: false });
    },
  ],
  [
    'whoever is on duty may not follow alarms',
    async () => {
      await world.nawaina.query(
        `insert into duty_hours (shift, staff_id, weekday, first_hour, end_hour)
         select uuidv7(), $1, d, 0, 24 from generate_series(0, 6) d`,
        [accountant.id],
      );
    },
  ],
])('AC-5 it rings at everybody from the first second when %s', async (_, prepare) => {
  const { nawaina, owner } = world;
  await prepare();
  const { id } = await pressed();
  // In the same moment, without waiting for anybody who looks.
  expect(await ringsAt(nawaina, huda, id)).toBe(true);
  expect(await ringsAt(nawaina, owner, id)).toBe(true);
});

test('AC-5 when the panel closes ten seconds later, it rings at everybody then', async () => {
  const { nawaina, owner } = world;
  await putOnDuty(nawaina, owner, reem);
  const hers = await opens(reem);
  const { id } = await pressed();
  await letAlarmAge(nawaina, id, 10);
  await sleep(1_500);
  expect(await ringsAt(nawaina, huda, id)).toBe(false);
  await hers.close();
  await rung(huda, id);
});

test('AC-5 a panel that vanished without a word counts as closed after 15 seconds', async () => {
  const { nawaina, owner } = world;
  await putOnDuty(nawaina, owner, reem);
  const hers = await opens(reem);
  const { id } = await pressed();
  hers.vanish();
  await letPanelsAge(nawaina, reem, 16);
  await rung(huda, id);
});

test('AC-5 a server that restarts in between forgets nothing', async () => {
  const { nawaina, owner } = world;
  await putOnDuty(nawaina, owner, reem);
  await opens(reem);
  const { id } = await pressed();
  await letAlarmAge(nawaina, id, 45);
  await nawaina.stopServer();
  await letAlarmAge(nawaina, id, 20);
  await nawaina.startServer();
  startedAt = Date.now();
  await rung(huda, id);
  const kinds = (await eventsOf(id)).map(({ kind }) => kind);
  expect(kinds).toEqual(['pressed', 'rang', 'rang']);
});

test('AC-6 of two who press at the same moment one follows, and the other reads who', async () => {
  const { nawaina, owner } = world;
  const { id } = await pressed();
  const both = await Promise.all(
    [reem, huda].map((staff) => panelSays(nawaina, staff, 'POST', `alarms/${id}/follow`, {})),
  );
  expect(both.map(({ status }) => status).sort()).toEqual([200, 409]);
  expect(both.find(({ status }) => status === 409)?.body.code).toBe('already_followed');
  const winner = both[0]?.status === 200 ? reem : huda;
  const loser = winner === reem ? huda : reem;
  expect(await panel(nawaina, loser, 'GET', `alarms/${id}`)).toMatchObject({
    state: 'followed',
    follower: { name: winner.name, isMe: false },
  });
  for (const staff of [reem, huda, owner]) expect(await ringsAt(nawaina, staff, id)).toBe(false);
  expect(await alarmOf(nawaina, customer)).toMatchObject({
    state: 'followed',
    follower: winner.name.split(' ')[0],
  });
});

test('AC-6 a follower whose panel is away for 60 seconds gives the alarm back to everybody', async () => {
  const { nawaina, owner } = world;
  await judgesFollowers();
  const hers = await opens(reem);
  const { id } = await pressed();
  await panel(nawaina, reem, 'POST', `alarms/${id}/follow`, {});
  hers.vanish();
  await letAlarmAge(nawaina, id, 50);
  await letPanelsAge(nawaina, reem, 50);
  await sleep(2_000);
  expect(await ringsAt(nawaina, huda, id)).toBe(false);
  await letAlarmAge(nawaina, id, 11);
  await letPanelsAge(nawaina, reem, 11);
  await rung(huda, id);
  await rung(owner, id);
  expect(await alarmOf(nawaina, customer)).toMatchObject({
    state: 'ringing',
    follower: null,
    lostFollower: 'ريم',
  });
  await panel(nawaina, huda, 'POST', `alarms/${id}/follow`, {});
  expect(await alarmOf(nawaina, customer)).toMatchObject({
    state: 'followed',
    follower: 'هدى',
    lostFollower: null,
  });
});

test('AC-6 a server that was away for longer than a minute takes the alarm from nobody whose panel stays open', async () => {
  const { nawaina } = world;
  const { id } = await pressed();
  await opens(reem);
  await panel(nawaina, reem, 'POST', `alarms/${id}/follow`, {});
  await nawaina.stopServer();
  await letAlarmAge(nawaina, id, 70);
  await letPanelsAge(nawaina, reem, 70);
  await nawaina.startServer();
  startedAt = Date.now();
  // Longer than the first look, and until the panel has said again that it is there.
  await sleep(5_000);
  expect(await alarmOf(nawaina, customer)).toMatchObject({ state: 'followed', follower: 'ريم' });
});

test('AC-6 a follower who closes the page keeps the alarm for 60 seconds, and one who is back in time keeps it', async () => {
  const { nawaina } = world;
  await judgesFollowers();
  const hers = await opens(reem);
  const { id } = await pressed();
  await panel(nawaina, reem, 'POST', `alarms/${id}/follow`, {});
  await hers.close();
  await sleep(2_500);
  expect(await ringsAt(nawaina, huda, id)).toBe(false);
  await opens(reem);
  await sleep(1_500);
  expect(await alarmOf(nawaina, customer)).toMatchObject({ state: 'followed', follower: 'ريم' });
});

test('AC-7 «أنا بخير» leaves the alarm open, and only a follower closes it, with a reason', async () => {
  const { nawaina } = world;
  const { id } = await pressed();
  expect(good(await sayFine(nawaina, customer, id))).toMatchObject({ state: 'ringing' });
  expect((await alarmOf(nawaina, customer))?.fineAt).toBeTruthy();
  expect(await ringsAt(nawaina, reem, id)).toBe(true);
  const close = (staff: Staff, body: Json) =>
    panelSays(nawaina, staff, 'POST', `alarms/${id}/close`, body).then(({ status }) => status);
  expect(await close(reem, { reason: 'خلاف وانتهى' })).toBe(409);
  await panel(nawaina, reem, 'POST', `alarms/${id}/follow`, {});
  for (const reason of ['', '   ', 'لا']) expect(await close(reem, { reason })).toBe(400);
  expect(await close(reem, {})).toBe(400);
  // Whoever does not follow it does not close it either.
  expect(await close(huda, { reason: 'خلاف وانتهى' })).toBe(409);
  expect(await close(accountant, { reason: 'خلاف وانتهى' })).toBe(403);
  // Past the server: the database refuses it too.
  await expect(
    nawaina.query(`update alarms set state = 'closed', closed_at = clock_timestamp() where id = $1`, [id]),
  ).rejects.toThrow();
  expect(await alarmOf(nawaina, customer)).toMatchObject({ state: 'followed' });
  expect(await close(reem, { reason: 'خلاف وانتهى' })).toBe(200);
  expect(await alarmOf(nawaina, customer)).toMatchObject({ state: 'closed' });
  expect(await close(reem, { reason: 'خلاف وانتهى' })).toBe(409);
  // It can neither be opened again nor taken.
  await expect(
    nawaina.query(`update alarms set state = 'ringing', follower_id = null where id = $1`, [id]),
  ).rejects.toThrow();
  await expect(nawaina.query('delete from alarm_events where alarm_id = $1', [id])).rejects.toThrow();
});

test('AC-7 nobody touches the alarm of somebody else', async () => {
  const { nawaina } = world;
  const { id } = await pressed();
  for (const answer of [
    await sayFine(nawaina, captain, id),
    await moveTo(nawaina, captain, id, around(2)),
    await sayFine(nawaina, captain, randomUUID()),
  ]) {
    expect(answer).toMatchObject({ status: 404, body: { code: 'not_found' } });
  }
  expect((await press(nawaina, { token: '' })).status).toBe(401);
});

test.each(['customer', 'captain'] as const)(
  'AC-8 nothing that the other side gets changes when the %s presses',
  async (side) => {
    const { nawaina } = world;
    const { id: rideId } = await rideIn(nawaina, 'in_progress', { customer, captain });
    const [one, other] = side === 'customer' ? [customer, captain] : [captain, customer];
    /** Everything that this app asks for, without the clock. */
    const all = async () => {
      const asked =
        other === customer
          ? [`rides/${rideId}`, 'rides/current', 'rides', 'me', 'me/about', 'home', 'alarms/current']
          : ['captain/work', 'captain/rides', 'captain/about', 'home', 'alarms/current'];
      const answers = await Promise.all(
        asked.map((path) => ask(nawaina, 'GET', path, { token: other.token })),
      );
      return JSON.stringify(answers, (key, value) => (key === 'now' ? undefined : value));
    };
    // Whatever still follows from the start has happened.
    await sleep(1_500);
    const line = await listen(nawaina, other);
    await until('the first message', async () => line.messages.length > 0);
    const [before, heard] = [await all(), line.messages.length];
    const [ride] = await nawaina.query('select * from rides where id = $1', [rideId]);

    const alarm = good(await press(nawaina, one, { rideId }));
    good(await moveTo(nawaina, one, alarm.id, around(3)));
    await panel(nawaina, reem, 'POST', `alarms/${alarm.id}/follow`, {});
    good(await sayFine(nawaina, one, alarm.id));
    await sleep(1_000);
    expect(await all()).toBe(before);
    expect(line.messages.length).toBe(heard);
    expect((await nawaina.query('select * from rides where id = $1', [rideId]))[0]).toEqual(ride);
    await line.close();
  },
);

test('AC-9 the button works for a captain who is suspended', async () => {
  const { nawaina } = world;
  const reviewer = await openAccount(nawaina, 'captainReviewer', 'جمال المجرّب');
  const other = await newCaptain(nawaina);
  good(await suspend(nawaina, reviewer, other));
  const answer = good(await press(nawaina, other));
  expect(answer.state).toBe('ringing');
  expect(await ringsAt(nawaina, reem, answer.id)).toBe(true);
});

test('AC-9 without a place the team sees none and why, and a place that comes later moves', async () => {
  const { nawaina } = world;
  const { id } = await pressed({ place: null, noPlace: 'refused' });
  expect(await panel(nawaina, reem, 'GET', `alarms/${id}`)).toMatchObject({
    place: null,
    noPlace: 'refused',
  });
  expect(await alarmOf(nawaina, customer)).toMatchObject({ hasPlace: false });
  good(await moveTo(nawaina, customer, id, around(1)));
  expect(await panel(nawaina, reem, 'GET', `alarms/${id}`)).toMatchObject({
    place: { at: around(1) },
    noPlace: null,
  });
  good(await moveTo(nawaina, customer, id, around(2)));
  const page = await panel(nawaina, reem, 'GET', `alarms/${id}`);
  expect(page).toMatchObject({ place: { at: around(2) } });
  expect((await alarmOf(nawaina, customer))?.hasPlace).toBe(true);
});

test('AC-9 somebody outside Syria is not turned away', async () => {
  const { nawaina } = world;
  const answer = await press(nawaina, customer, { place: { longitude: 28.97, latitude: 41.01 } });
  expect(answer.status).toBe(201);
});

test('AC-10 a captain who withdraws because the area is dangerous loses nothing, and the team reads why', async () => {
  const { nawaina } = world;
  const { id } = await rideIn(nawaina, 'accepted', { customer, captain });
  const about = async () => {
    const known = good(await ask(nawaina, 'GET', 'captain/about', { token: captain.token }));
    // The one that is left is theirs no longer. All others stay as they are.
    const { rides } = good(await ask(nawaina, 'GET', 'captain/rides', { token: captain.token }));
    const [row] = await nawaina.query('select * from captains where id = $1', [captain.id]);
    return { known, rides: (rides as Json[]).filter((ride) => ride.id !== id), row };
  };
  const before = await about();
  const body = { reason: 'unsafe_area' };
  const path = `captain/rides/${id}/withdraw`;
  good(await ask(nawaina, 'POST', path, { token: captain.token, body }));
  expect(await about()).toEqual(before);
  const { rides: theirs } = good(await ask(nawaina, 'GET', 'captain/rides', { token: captain.token }));
  expect((theirs as Json[]).map((ride) => ride.id)).not.toContain(id);
  expect(good(await workOf(nawaina, captain))).toMatchObject({ atWork: true, ride: null });
  const ride = good(await rideOf(nawaina, customer, id));
  expect(ride.state).toBe('searching');
  // Why somebody left is for the team, not for the customer.
  expect(JSON.stringify(ride)).not.toContain('unsafe');
  const page = await panel(nawaina, world.owner, 'GET', `rides/${id}`);
  expect((page.events as Json[]).find(({ kind }) => kind === 'withdrew')).toMatchObject({
    reason: 'unsafe_area',
  });
  expect((await ask(nawaina, 'POST', path, { token: captain.token, body: { reason: 'bored' } })).status).toBe(
    400,
  );
});

test('AC-10 an older app that gives no reason still withdraws', async () => {
  const { nawaina } = world;
  const { id } = await rideIn(nawaina, 'accepted', { customer, captain });
  // Without any body, as those apps do.
  good(await ask(nawaina, 'POST', `captain/rides/${id}/withdraw`, { token: captain.token }));
  expect(good(await rideOf(nawaina, customer, id)).state).toBe('searching');
});

test('AC-13 on a ride the panel names the car and both sides, and outside a ride neither', async () => {
  const { nawaina } = world;
  const { id: rideId } = await rideIn(nawaina, 'in_progress', { customer, captain });
  good(await sendPosition(nawaina, captain, around(0)));
  const on = await pressed({ rideId });
  const page = await panel(nawaina, reem, 'GET', `alarms/${on.id}`);
  expect(page).toMatchObject({
    side: 'customer',
    ride: { id: rideId },
    car: { plate: captain.plate, place: { at: around(0) } },
    customer: { name: 'خالد الحسن' },
    captain: { name: 'أحمد العلي' },
  });
  // Numbers are hidden until somebody asks, and asking leaves a line in the log.
  expect(JSON.stringify(page)).not.toContain(customer.number);
  const shown = await panel(nawaina, reem, 'POST', `alarms/${on.id}/numbers`, {
    whose: 'customer',
    toCall: true,
  });
  expect(shown.number).toBe(customer.number);
  const [line] = await nawaina.query<{ staff_id: string; all: string }>(
    `select staff_id, row_to_json(l)::text as all from audit_log l where action = 'alarm_number_shown' order by id desc limit 1`,
  );
  expect(line?.staff_id).toBe(reem.id);
  expect(line?.all).not.toContain(customer.number);
  expect((await eventsOf(on.id)).at(-1)).toMatchObject({ kind: 'called', staff_id: reem.id });

  await quiet(nawaina);
  await clearStreets(nawaina);
  const { id } = await pressed();
  expect(await panel(nawaina, reem, 'GET', `alarms/${id}`)).toMatchObject({
    ride: null,
    car: null,
    captain: null,
  });
  expect((await panelSays(nawaina, reem, 'POST', `alarms/${id}/numbers`, { whose: 'captain' })).status).toBe(
    404,
  );
});

test('AC-13 the car of the alarm stays the one of the press when the captain withdraws', async () => {
  const { nawaina } = world;
  const { id: rideId } = await rideIn(nawaina, 'accepted', { customer, captain });
  const { id } = await pressed({ rideId });
  good(await act(nawaina, captain, rideId, 'withdraw'));
  expect(await panel(nawaina, reem, 'GET', `alarms/${id}`)).toMatchObject({
    car: { plate: captain.plate },
    captain: { name: 'أحمد العلي' },
  });
});

test('AC-13 an alarm that arrives late names the car of the press, not the one of the next captain', async () => {
  const { nawaina } = world;
  const other = await newCaptain(nawaina, { name: 'سامر النجار' });
  const { id: rideId } = await rideIn(nawaina, 'accepted', { customer, captain });
  good(await act(nawaina, captain, rideId, 'withdraw'));
  await works(nawaina, other, HERE);
  good(await accept(nawaina, other, (await ring(nawaina, other)).id));
  expect(good(await rideOf(nawaina, customer, rideId))).toMatchObject({ captain: { plate: other.plate } });
  const { id } = await pressed({ rideId, plate: captain.plate, ago: 90 });
  expect(await panel(nawaina, reem, 'GET', `alarms/${id}`)).toMatchObject({
    car: { plate: captain.plate },
    captain: { name: 'أحمد العلي' },
  });
});

test('AC-14 a second press during an open alarm leads to the same one, and the follower stays', async () => {
  const { nawaina } = world;
  const { id } = await pressed();
  await panel(nawaina, reem, 'POST', `alarms/${id}/follow`, {});
  const again = good(await press(nawaina, customer, { place: around(4) }));
  expect(again).toMatchObject({ id, state: 'followed', follower: 'ريم' });
  // Two at the same moment, with nothing open, make one as well.
  await quiet(nawaina);
  const both = await Promise.all([press(nawaina, customer), press(nawaina, customer)]);
  expect(new Set(both.map((one) => good(one).id)).size).toBe(1);
});

test('«جرّب الجرس» rings at the person on duty alone', async () => {
  const { nawaina, owner } = world;
  await putOnDuty(nawaina, owner, reem);
  await opens(reem);
  await opens(huda);
  const answer = await panel(nawaina, owner, 'POST', 'alarms/test', {});
  expect(answer.names).toEqual([reem.name]);
  expect((await newsOf(nawaina, reem)).bellAt).toBeTruthy();
  expect((await newsOf(nawaina, huda)).bellAt).toBeNull();
  expect((await newsOf(nawaina, owner)).bellAt).toBeNull();
});

test('a captain off work can press too, and nobody learns where they are afterwards', async () => {
  const { nawaina } = world;
  good(await setAtWork(nawaina, captain, false));
  const alarm = good(await press(nawaina, captain, { place: around(5) }));
  await panel(nawaina, reem, 'POST', `alarms/${alarm.id}/follow`, {});
  await panel(nawaina, reem, 'POST', `alarms/${alarm.id}/close`, { reason: 'ضغط بالخطأ' });
  const answer = good(await moveTo(nawaina, captain, alarm.id, around(6)));
  expect(answer.state).toBe('closed');
  const [places] = await nawaina.query<{ count: string }>(
    'select count(*) from alarm_places where alarm_id = $1',
    [alarm.id],
  );
  expect(places?.count).toBe('1');
});

test('the page of an alarm belongs to whoever may follow, also past the menu', async () => {
  const { nawaina } = world;
  const { id } = await pressed();
  for (const path of ['alarms', `alarms/${id}`, 'duty', 'alarms/news']) {
    expect((await send(nawaina, 'GET', `admin/${path}`, { cookie: accountant.cookie })).status, path).toBe(
      403,
    );
    expect((await send(nawaina, 'GET', `admin/${path}`)).status, path).toBe(401);
  }
});
