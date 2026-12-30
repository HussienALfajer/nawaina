// S-023, AC-11 and AC-12: the week of duty, the live map, and the number of the police.
import { ask } from '@nawaina/test-environment/phones';
import {
  around,
  type Captain,
  type Customer,
  clearStreets,
  good,
  HERE,
  type Json,
  newCaptain,
  newCustomer,
  rideIn,
  setAtWork,
  works,
} from '@nawaina/test-environment/rides';
import { inSyria, panel, panelSays, press, quiet, setPolicePhone } from '@nawaina/test-environment/safety';
import { openAccount, type Staff } from '@nawaina/test-environment/staff';
import { afterAll, beforeAll, beforeEach, expect, test } from 'vitest';
import { type Rides, startRides } from '../rides/world.ts';

let world: Rides;
let customer: Customer;
let captain: Captain;
let reem: Staff;
let huda: Staff;
beforeAll(async () => {
  world = await startRides();
  [customer, captain] = await Promise.all([newCustomer(world.nawaina), newCaptain(world.nawaina)]);
  reem = await openAccount(world.nawaina, 'support', 'ريم المجرّبة');
  huda = await openAccount(world.nawaina, 'phoneAgent', 'هدى المجرّبة');
});
afterAll(() => world?.close());
beforeEach(async () => {
  await quiet(world.nawaina);
  await clearStreets(world.nawaina);
});

const [SUNDAY, MONDAY, SATURDAY] = [0, 1, 6];
const add = (staff: Staff, weekday: number, from: number, to: number, by = world.owner) =>
  panelSays(world.nawaina, by, 'POST', 'duty', { staffId: staff.id, weekday, from, to });
const week = () =>
  panel(world.nawaina, reem, 'GET', 'duty') as Promise<Json & { emptyHours: number; shifts: Json[] }>;

test('AC-11 a night across midnight, two in one hour and hours without anybody are counted rightly', async () => {
  const { nawaina } = world;
  expect((await week()).emptyHours).toBe(168);
  expect((await add(reem, SUNDAY, 8, 16)).status).toBe(200);
  expect((await week()).emptyHours).toBe(160);
  // From 22:00 until 06:00 the next morning.
  expect((await add(huda, SUNDAY, 22, 6)).status).toBe(200);
  expect((await week()).emptyHours).toBe(152);
  // Both share four hours, which are not empty twice.
  expect((await add(huda, SUNDAY, 12, 16)).status).toBe(200);
  expect((await week()).emptyHours).toBe(152);
  // The last night of the week goes into its first morning.
  expect((await add(reem, SATURDAY, 23, 1)).status).toBe(200);
  const { shifts, emptyHours } = await week();
  expect(emptyHours).toBe(150);
  // A night is one line for a person, whatever the database makes of it.
  expect(shifts).toHaveLength(4);
  expect(shifts).toContainEqual(
    expect.objectContaining({ staffId: huda.id, weekday: SUNDAY, from: 22, to: 6 }),
  );
  const rows = await nawaina.query(
    `select weekday, first_hour, end_hour from duty_hours where staff_id = $1 and (first_hour = 22 or end_hour = 6)
     order by weekday`,
    [huda.id],
  );
  expect(rows).toEqual([
    { weekday: SUNDAY, first_hour: 22, end_hour: 24 },
    { weekday: MONDAY, first_hour: 0, end_hour: 6 },
  ]);
});

test('AC-11 the whole day, and until midnight', async () => {
  expect((await add(reem, SUNDAY, 0, 24)).status).toBe(200);
  expect((await add(huda, MONDAY, 20, 24)).status).toBe(200);
  expect((await week()).emptyHours).toBe(168 - 24 - 4);
  for (const [from, to] of [
    [8, 8],
    [-1, 4],
    [24, 2],
    [3, 25],
    [1.5, 4],
  ]) {
    expect((await add(reem, 3, Number(from), Number(to))).status, `${from} to ${to}`).toBe(400);
  }
});

test('AC-11 nobody is on duty twice in the same hour, and a change moves or removes the whole night', async () => {
  const { nawaina, owner } = world;
  const made = await add(reem, SUNDAY, 22, 6);
  expect((await add(reem, MONDAY, 5, 9)).status).toBe(409);
  expect((await add(reem, MONDAY, 6, 9)).status).toBe(200);
  const night = (made.body.shifts as Json[]).find(({ from }) => from === 22);
  const changed = { staffId: huda.id, weekday: SATURDAY, from: 20, to: 24 };
  await panel(nawaina, owner, 'POST', `duty/${night?.id}`, changed);
  const now = await week();
  expect(now.emptyHours).toBe(168 - 4 - 3);
  expect(now.shifts).toContainEqual(expect.objectContaining(changed));
  await panel(nawaina, owner, 'POST', `duty/${night?.id}/remove`, {});
  expect((await week()).emptyHours).toBe(165);
});

test('AC-11 only the owner changes it, and only people who may follow stand there', async () => {
  const { nawaina } = world;
  expect((await add(reem, SUNDAY, 8, 16, reem)).status).toBe(403);
  const accountant = await openAccount(nawaina, 'accountant', 'دعاء المجرّبة');
  expect((await add(accountant, SUNDAY, 8, 16)).status).toBe(409);
  const names = ((await week()).people as Json[]).map(({ name }) => name);
  expect(names).toEqual(expect.arrayContaining([reem.name, huda.name, world.owner.name]));
  expect(names).not.toContain(accountant.name);
});

test('AC-11 who is on duty now is decided by the clock of Syria', async () => {
  const { nawaina, owner } = world;
  const { weekday, hour } = inSyria();
  await add(reem, weekday, hour, hour === 23 ? 24 : hour + 1);
  const other = (hour + 2) % 24;
  await add(huda, hour + 2 >= 24 ? (weekday + 1) % 7 : weekday, other, other === 23 ? 24 : other + 1);
  // Unless the hour has changed since the first line of this test.
  if (inSyria().hour !== hour) return;
  const { onDuty } = await panel(nawaina, owner, 'GET', 'alarms');
  expect((onDuty as Json[]).map(({ name }) => name)).toEqual([reem.name]);
});

test('AC-12 «الآن» shows running rides, free captains at work and alarms, and nobody who is off work', async () => {
  const { nawaina } = world;
  const [free, off] = await Promise.all([
    newCaptain(nawaina, { name: 'سامر النجار' }),
    newCaptain(nawaina, { name: 'فادي الغائب' }),
  ]);
  const { id } = await rideIn(nawaina, 'in_progress', { customer, captain });
  await works(nawaina, free, around(3));
  await works(nawaina, off, around(5));
  good(await setAtWork(nawaina, off, false));
  const alarm = good(await press(nawaina, customer, { rideId: id }));
  const now = await panel(nawaina, reem, 'GET', 'live');
  expect(now.rides).toEqual([
    expect.objectContaining({ id, state: 'in_progress', captain: 'أحمد العلي', place: HERE }),
  ]);
  expect(now.captains).toEqual([
    expect.objectContaining({ id: free.id, name: 'سامر النجار', place: around(3) }),
  ]);
  expect(now.alarms).toEqual([expect.objectContaining({ id: alarm.id })]);
  expect(JSON.stringify(now)).not.toContain('فادي');
  expect(JSON.stringify(now)).not.toContain(off.id);
});

test('AC-12 the map needs `readRides`, and alarms on it are for whoever may follow them', async () => {
  const { nawaina } = world;
  good(await press(nawaina, customer));
  const reviewer = await openAccount(nawaina, 'captainReviewer', 'جمال المجرّب');
  const answer = await panelSays(nawaina, reviewer, 'GET', 'live');
  const { permissions } = (await panel(nawaina, reviewer, 'GET', '../staff/sessions/current')) as {
    permissions: string[];
  };
  if (permissions.includes('readRides')) expect(answer.body.alarms).toEqual([]);
  else expect(answer.status).toBe(403);
});

test('AC-12 without a number of the police no phone gets one, and the panel says that it is missing', async () => {
  const { nawaina, owner } = world;
  const phoneReads = async () => (await ask(nawaina, 'GET', 'home')).body.policePhone;
  await setPolicePhone(nawaina, owner, null);
  expect(await phoneReads()).toBeNull();
  expect((await panel(nawaina, reem, 'GET', 'alarms')).policePhone).toBeNull();
  await setPolicePhone(nawaina, owner, '+963 000 000 112');
  expect(await phoneReads()).toBe('+963000000112');
  expect((await panelSays(nawaina, reem, 'POST', 'settings', { policePhone: '113' })).status).toBe(403);
  // An alarm that is under way is never refused for it.
  await setPolicePhone(nawaina, owner, null);
  expect((await press(nawaina, customer)).status).toBe(201);
});
