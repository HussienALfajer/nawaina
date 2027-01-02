// S-029, AC-10 and AC-11 at the server: doors of a big place, as destination and as pickup. Sentence 20 of what the
// owner approved.
import { randomUUID } from 'node:crypto';
import {
  addPlace,
  chosen,
  GARAGE,
  type PlaceWithDoors,
  priceOf,
  saveDoors,
  savedDoors,
} from '@nawaina/test-environment/aleppo';
import { ask } from '@nawaina/test-environment/phones';
import {
  accept,
  act,
  at,
  clearStreets,
  good,
  HERE,
  type Json,
  letTimePass,
  marksOf,
  newCustomer,
  north,
  type Point,
  rideOf,
  THERE,
} from '@nawaina/test-environment/rides';
import { familySees, share } from '@nawaina/test-environment/safety';
import { openAccount, send } from '@nawaina/test-environment/staff';
import { afterAll, beforeAll, beforeEach, expect, test } from 'vitest';
import { type AleppoWorld, startAleppo } from './world.ts';

let world: AleppoWorld;
beforeAll(async () => {
  world = await startAleppo();
}, 120_000);
afterAll(() => world?.close());
beforeEach(() => clearStreets(world.nawaina));

/** On streets on three sides of the hospital, each more than 150 m from the others. */
const HOSPITAL = at(37.0617249, 36.5849917);
const MAIN = at(37.06, 36.5846);
const EMERGENCY = at(37.0625, 36.5861);
const STAFF_DOOR = at(37.0622, 36.5826);
const DOORS = [
  { name: 'المدخل الرئيسي', place: MAIN },
  { name: 'باب الإسعاف', place: EMERGENCY },
  { name: 'باب الموظفين', place: STAFF_DOOR },
];
const hospital = (name = `مستشفى ${randomUUID().slice(0, 6)}`) => world.hospital(name, HOSPITAL, DOORS);
const doorOf = ({ doors }: PlaceWithDoors, name: string) => {
  const door = doors.find((one) => one.name === name);
  if (!door) throw new Error(`no door ${name}`);
  return door;
};
type Listed = Json & { name: string; doors: { id: string; name: string }[] };
const list = async () =>
  good(await ask(world.nawaina, 'GET', 'landmarks')) as { landmarks: Listed[]; aleppo: Listed[] };
/** The place as both sides of a ride see it, within the seven decimals of the database. */
const near = ({ longitude, latitude }: Point) => ({
  longitude: expect.closeTo(longitude, 5),
  latitude: expect.closeTo(latitude, 5),
});

test('AC-10 the app knows the doors, the main entrance first, and Aleppo apart so that older apps do not list it', async () => {
  const made = await hospital();
  const { landmarks, aleppo } = await list();
  expect(landmarks.find(({ id }) => id === made.id)?.doors.map(({ name }) => name)).toEqual(
    DOORS.map(({ name }) => name),
  );
  expect(landmarks.every(({ name }) => name !== 'كراجات حلب')).toBe(true);
  expect(aleppo.map(({ name }) => name)).toEqual(['كراجات حلب', 'جامعة حلب', 'مطار حلب']);
});

test('AC-10 two doors cost the same, as destination and as pickup, and the quote names the door', async () => {
  const { nawaina } = world;
  const khaled = await newCustomer(nawaina);
  const made = await hospital();
  const wanted = world.cost(await world.way(HERE, HOSPITAL));
  for (const { name, place } of DOORS) {
    const there = await priceOf(nawaina, khaled, { to: chosen(made, doorOf(made, name)) });
    expect(there).toMatchObject({ price: wanted, to: { name: `${name}، ${made.name}`, ...near(place) } });
  }
  const pickups = await Promise.all(
    made.doors.map((door) => priceOf(nawaina, khaled, { from: chosen(made, door), to: THERE })),
  );
  expect(new Set(pickups.map(({ price }) => price)).size).toBe(1);
  expect(pickups[1]?.from).toMatchObject({ name: `باب الإسعاف، ${made.name}`, ...near(EMERGENCY) });
  // To Aleppo and back as well.
  const far = await Promise.all(
    made.doors.map((door) => priceOf(nawaina, khaled, { from: chosen(made, door), to: GARAGE })),
  );
  expect(far.map(({ price }) => price)).toEqual([900_00, 900_00, 900_00]);
});

test('AC-10 whoever names no door gets the main entrance', async () => {
  const { nawaina } = world;
  const khaled = await newCustomer(nawaina);
  const made = await hospital();
  // An older app does not ask, and its customer finds the way from the main entrance.
  expect(await priceOf(nawaina, khaled, { to: chosen(made) })).toMatchObject({
    to: { name: `المدخل الرئيسي، ${made.name}`, ...near(MAIN) },
  });
});

test('AC-10 the captain is led to the door, arrives at the door, and everybody reads its name', async () => {
  const { nawaina } = world;
  const two = await world.two();
  const made = await hospital();
  const from = chosen(made, doorOf(made, 'باب الإسعاف'));
  const name = `باب الإسعاف، ${made.name}`;
  const { ride, offer } = await world.ordered(two, { from, to: THERE, stands: EMERGENCY });
  expect(offer).toMatchObject({ from: { name, ...near(EMERGENCY) } });
  good(await accept(nawaina, two.captain, offer.id));
  const way = good(
    await ask(nawaina, 'POST', 'captain/way', {
      token: two.captain.token,
      body: { rideId: ride.id, place: HERE, heading: null },
    }),
  ) as { line: Point[] };
  const end = way.line.at(-1) as Point;
  const away = Math.hypot(
    (end.longitude - EMERGENCY.longitude) * 89_300,
    (end.latitude - EMERGENCY.latitude) * 111_000,
  );
  expect(away, JSON.stringify(end)).toBeLessThan(60);
  const { url } = good(await share(nawaina, two.customer, ride.id));
  expect(good(await familySees(nawaina, url))).toMatchObject({ from: { name } });

  good(await act(nawaina, two.captain, ride.id, 'arrive', { place: EMERGENCY }));
  expect(await marksOf(nawaina, ride.id)).toEqual([]);
  const { code } = good(await rideOf(nawaina, two.customer, ride.id));
  good(await act(nawaina, two.captain, ride.id, 'start', { place: EMERGENCY, code }));
  good(await act(nawaina, two.captain, ride.id, 'finish', { place: THERE, received: ride.price }));
  expect(good(await rideOf(nawaina, two.customer, ride.id))).toMatchObject({
    state: 'completed',
    from: { name },
  });
});

test('AC-10 at the other side of the hospital the captain has not arrived', async () => {
  const { nawaina } = world;
  const two = await world.two();
  const made = await hospital();
  const from = chosen(made, doorOf(made, 'باب الإسعاف'));
  const { ride, offer } = await world.ordered(two, { from, to: THERE, stands: EMERGENCY });
  good(await accept(nawaina, two.captain, offer.id));
  const early = await act(nawaina, two.captain, ride.id, 'arrive', { place: MAIN });
  expect(early.status).toBeGreaterThanOrEqual(400);
  expect(good(await rideOf(nawaina, two.customer, ride.id)).state).toBe('accepted');
});

test('AC-11 a place or a door that moves or hides changes the next price, and no ride that was ordered', async () => {
  const { nawaina, owner } = world;
  const two = await world.two();
  const made = await hospital();
  const emergency = doorOf(made, 'باب الإسعاف');
  const { ride, offer } = await world.ordered(two, { to: chosen(made, emergency) });
  const before = { name: `باب الإسعاف، ${made.name}`, ...near(EMERGENCY) };
  const moved = north(EMERGENCY, 120);
  const place = north(HOSPITAL, 90);
  const doors = made.doors.map((door) => (door.id === emergency.id ? { ...door, ...moved } : door));
  await savedDoors(nawaina, owner, made.id, { place, doors });
  expect(good(await rideOf(nawaina, two.customer, ride.id))).toMatchObject({ price: ride.price, to: before });
  const khaled = await newCustomer(nawaina);
  const next = await priceOf(nawaina, khaled, { to: chosen(made, emergency) });
  expect(next).toMatchObject({
    to: { name: before.name, ...near(moved) },
    price: world.cost(await world.way(HERE, place)),
  });

  const hidden = made.doors.map((door) =>
    door.id === emergency.id ? { ...door, ...moved, isHidden: true } : door,
  );
  await savedDoors(nawaina, owner, made.id, { place, doors: hidden });
  const listed = (await list()).landmarks.find(({ id }) => id === made.id);
  expect(listed?.doors.map(({ name }) => name)).toEqual(['المدخل الرئيسي', 'باب الموظفين']);
  // A phone that has not heard of it yet is led to the main entrance, and reads that before it orders.
  expect((await priceOf(nawaina, khaled, { to: chosen(made, emergency) })).to.name).toBe(
    `المدخل الرئيسي، ${made.name}`,
  );
  good(await accept(nawaina, two.captain, offer.id));
  expect(good(await rideOf(nawaina, two.customer, ride.id))).toMatchObject({ price: ride.price, to: before });
});

test('AC-11 whoever changes only a door does not take back where a colleague has just put the place', async () => {
  const { nawaina, owner } = world;
  const made = await hospital();
  const colleague = await openAccount(nawaina, 'owner', 'هدى المجرّبة');
  const place = north(HOSPITAL, 90);
  await savedDoors(nawaina, colleague, made.id, { place, doors: [] });
  const door = doorOf(made, 'باب الإسعاف');
  await savedDoors(nawaina, owner, made.id, { doors: [{ ...door, isHidden: true }] });
  const lines = await nawaina.query<{ who: string }>(
    `select staff_id as who from audit_log where subject = $1 and action = 'landmark_moved'`,
    [made.id],
  );
  expect(lines).toEqual([{ who: colleague.id }]);
  const khaled = await newCustomer(nawaina);
  expect((await priceOf(nawaina, khaled, { to: chosen(made) })).price).toBe(
    world.cost(await world.way(HERE, place)),
  );
});

test('AC-11 two people at one door: whoever moves it does not show it again, and whoever hides it does not move it', async () => {
  const { nawaina, owner } = world;
  const { id, ...made } = await hospital();
  const door = doorOf({ id, ...made }, 'باب الإسعاف');
  const colleague = await openAccount(nawaina, 'owner', 'هدى المجرّبة');
  const half = async (staff: typeof owner, what: Json) => {
    const body = { doors: [{ id: door.id, ...what }] };
    const answer = await send(nawaina, 'PUT', `admin/places/${id}/doors`, { cookie: staff.cookie, body });
    expect(answer.status).toBe(200);
    return doorOf((await answer.json()) as PlaceWithDoors, 'باب الإسعاف');
  };
  const { longitude, latitude } = north(EMERGENCY, 60);
  await half(colleague, { isHidden: true });
  expect(await half(owner, { longitude, latitude })).toMatchObject({ isHidden: true });
  const shown = await half(colleague, { isHidden: false });
  expect(shown.isHidden).toBe(false);
  expect(shown.latitude).toBeCloseTo(latitude, 6);
  const broken = { doors: [{ id: door.id, longitude }] };
  expect(
    (await send(nawaina, 'PUT', `admin/places/${id}/doors`, { cookie: owner.cookie, body: broken })).status,
  ).toBe(400);
});

test('AC-11 the log holds the old and the new value of every change', async () => {
  const { nawaina, owner } = world;
  const made = await hospital();
  const place = north(HOSPITAL, 50);
  const [main, emergency, staff] = made.doors as [
    PlaceWithDoors['doors'][0],
    PlaceWithDoors['doors'][0],
    PlaceWithDoors['doors'][0],
  ];
  await savedDoors(nawaina, owner, made.id, {
    place,
    doors: [main, { ...emergency, ...north(EMERGENCY, 60) }, { ...staff, isHidden: true }],
  });
  const written = () =>
    nawaina.query<{ action: string; who: string; old: Json; new: Json }>(
      'select action, staff_id as who, old, new from audit_log where subject = $1 order by id',
      [made.id],
    );
  const lines = (await written()).filter(({ action }) => !action.endsWith('_added'));
  expect(lines.map(({ action }) => action).sort()).toEqual([
    'door_changed',
    'door_changed',
    'landmark_moved',
  ]);
  for (const line of lines) {
    expect(line).toMatchObject({ who: owner.id, old: expect.anything(), new: expect.anything() });
    expect(line.old).not.toEqual(line.new);
  }
  // The owner reads it on «السجل».
  const answer = await send(nawaina, 'GET', 'admin/log?kind=city', { cookie: owner.cookie });
  const said = (await answer.json()) as { lines: Json[] };
  expect(answer.status, JSON.stringify(said)).toBe(200);
  const shown = said.lines.slice(0, 3);
  expect(shown.map(({ action }) => action).sort()).toEqual(lines.map(({ action }) => action).sort());
  expect(shown.every(({ newText }) => String(newText).includes(made.name))).toBe(true);
  // Saved again without a change: nothing to log.
  const again = await savedDoors(nawaina, owner, made.id, {
    place,
    doors: [main, { ...emergency, ...north(EMERGENCY, 60) }, { ...staff, isHidden: true }],
  });
  expect(again.doors).toHaveLength(3);
  expect((await written()).filter(({ action }) => !action.endsWith('_added'))).toHaveLength(3);
});

test('AC-11 a door 501 m away and a ninth one are refused, also when two people add one at the same moment', async () => {
  const { nawaina, owner } = world;
  const made = await addPlace(nawaina, owner, 'مستشفى الأبواب', HOSPITAL, 'hospital');
  const save = (doors: Parameters<typeof saveDoors>[3]['doors'], place: Point = HOSPITAL) =>
    saveDoors(nawaina, owner, made.id, { place, doors });
  // The metres of the database, on the ellipsoid.
  const [away] = await nawaina.query<{ near: Point; far: Point }>(
    `select json_build_object('longitude', st_x(a), 'latitude', st_y(a)) as near,
       json_build_object('longitude', st_x(b), 'latitude', st_y(b)) as far
     from (select st_project(p, 499, 0)::geometry as a, st_project(p, 501, 0)::geometry as b
       from (select st_setsrid(st_makepoint($1, $2), 4326)::geography as p) one) two`,
    [HOSPITAL.longitude, HOSPITAL.latitude],
  );
  const { near: close, far } = away as { near: Point; far: Point };
  const refused = await save([{ name: 'باب بعيد', ...far }]);
  expect(refused.status).toBe(400);
  expect(await refused.json()).toMatchObject({ code: 'validation_failed', reason: 'door_too_far' });
  const saved = await save([{ name: 'باب بعيد', ...close }]);
  expect(saved.status).toBe(200);
  // The place cannot move away from its doors either.
  const { doors } = (await saved.json()) as PlaceWithDoors;
  expect((await save(doors, at(HOSPITAL.longitude, HOSPITAL.latitude - 0.001))).status).toBe(400);

  const seven = Array.from({ length: 7 }, (_, index) => ({ name: `باب ${index}`, ...HOSPITAL }));
  // Past the page, with the rights of the server, at the same moment.
  const add = (name: string) =>
    nawaina.query(
      `insert into landmark_doors (landmark_id, name, place)
       values ($1, $2, (select place from landmarks where id = $1))`,
      [made.id, name],
    );
  for (const { name } of seven.slice(1)) await add(name);
  const two = await Promise.allSettled([add('باب أول'), add('باب ثان')]);
  expect(two.filter(({ status }) => status === 'fulfilled')).toHaveLength(1);
  const ninth = await save([...doors, { name: 'باب تاسع', ...HOSPITAL }]);
  expect(ninth.status).toBe(400);
});

test('AC-11 only somebody who may change places moves one or adds a door', async () => {
  const { nawaina } = world;
  const made = await hospital();
  const keep = { place: HOSPITAL, doors: made.doors };
  const accountant = await openAccount(nawaina, 'accountant');
  expect((await saveDoors(nawaina, accountant, made.id, keep)).status).toBe(403);
  await nawaina.query(
    `update role_permissions set is_on = true where role = 'support' and permission = 'changePlaces'`,
  );
  const support = await openAccount(nawaina, 'support');
  expect((await saveDoors(nawaina, support, made.id, keep)).status).toBe(200);
});

test('AC-11 a hidden place is no place to choose by its ID, and its name stays on rides that were ordered', async () => {
  const { nawaina, owner } = world;
  const two = await world.two();
  const made = await hospital();
  const { ride } = await world.ordered(two, { to: chosen(made, doorOf(made, 'باب الإسعاف')) });
  const hide = await send(nawaina, 'PUT', `admin/landmarks/${made.id}`, {
    cookie: owner.cookie,
    body: { state: 'hidden' },
  });
  expect(hide.status).toBe(200);
  await letTimePass(nawaina, ride.id, 5);
  expect(good(await rideOf(nawaina, two.customer, ride.id)).to).toMatchObject({
    name: `باب الإسعاف، ${made.name}`,
  });
  const khaled = await newCustomer(nawaina);
  // The point that the phone sent still works, without the door.
  const quote = await priceOf(nawaina, khaled, { to: chosen(made, doorOf(made, 'باب الإسعاف')) });
  expect(quote.to).toMatchObject({ name: made.name, ...near(HOSPITAL) });
});
