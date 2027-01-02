// S-029, AC-3 at the server: who changes the prices to Aleppo, when they start, and what stays as it was. Sentence 16
// of what the owner approved.
import { randomUUID } from 'node:crypto';
import {
  ALEPPO,
  addPlace,
  announce,
  announced,
  chosen,
  type Draft,
  drawAleppo,
  exampleOf,
  FURTHER_KM,
  GARAGE,
  HOUSE_FURTHER,
  homeOf,
  IN_ALEPPO,
  PENALTY,
  PRICES,
  priceOf,
  saveDoors,
  savedDoors,
  tablesAt,
} from '@nawaina/test-environment/aleppo';
import { approveArea, BORDER, nextInSyria, SERVICE_AREA } from '@nawaina/test-environment/city';
import { at, clearStreets, good, newCustomer, order, rideOf } from '@nawaina/test-environment/rides';
import { openAccount, send } from '@nawaina/test-environment/staff';
import { afterAll, beforeAll, beforeEach, expect, test } from 'vitest';
import { type AleppoWorld, startAleppo } from './world.ts';

let world: AleppoWorld;
let draft: Draft;
beforeAll(async () => {
  world = await startAleppo();
  draft = world.aleppo.draft;
}, 120_000);
afterAll(() => world?.close());
/** Only the first table, as the owner announced it. */
beforeEach(async () => {
  const { nawaina, aleppo } = world;
  await clearStreets(nawaina);
  await nawaina.query(`begin; set local session_replication_role = replica;
    delete from aleppo_points where table_id <> '${aleppo.table.id}';
    delete from aleppo_tables where id <> '${aleppo.table.id}'; commit;`);
});

const refused = async (answer: Promise<Response>) => {
  const refusal = await answer;
  return { status: refusal.status, body: await refusal.json() };
};
const change = (which: number, amounts: Partial<Draft['points'][number]>): Draft => ({
  ...draft,
  points: draft.points.map((point, index) => (index === which ? { ...point, ...amounts } : point)),
});
const logged = async () => {
  const answer = await send(world.nawaina, 'GET', 'admin/log?kind=city', { cookie: world.owner.cookie });
  const said = (await answer.json()) as { lines: Record<string, unknown>[] };
  expect(answer.status, JSON.stringify(said)).toBe(200);
  return said.lines;
};

test('AC-3 whatever makes a door dearer cannot start now: a higher amount, a point less, more or elsewhere', async () => {
  const { nawaina, owner } = world;
  const shop = await addPlace(nawaina, owner, 'سوق بعيد', HOUSE_FURTHER, 'market');
  const dearer: [string, Draft][] = [
    ['taxi', change(0, { taxi: 910_00 })],
    ['private', change(1, { private: 810_00 })],
    ['a kilometre', { ...draft, furtherKm: FURTHER_KM + 10_00 }],
    ['the penalty', { ...draft, penalty: PENALTY + 10_00 }],
    ['a point less', { ...draft, points: draft.points.slice(1) }],
    ['a point more', { ...draft, points: [...draft.points, { landmarkId: shop.id, ...PRICES.garage }] }],
  ];
  for (const [what, all] of dearer) {
    expect(await refused(announce(nawaina, owner, all)), what).toMatchObject({
      status: 400,
      body: { code: 'validation_failed', reason: 'rises_now' },
    });
    expect((await exampleOf(nawaina, owner, all, 0)).rises, what).toBe(true);
  }
  // A point that the owner has moved on the map is somewhere else in the next table.
  const { garage } = world.aleppo;
  expect((await saveDoors(nawaina, owner, garage.id, { place: HOUSE_FURTHER, doors: [] })).status).toBe(200);
  expect((await announce(nawaina, owner, draft)).status).toBe(400);
  expect((await saveDoors(nawaina, owner, garage.id, { place: GARAGE, doors: [] })).status).toBe(200);
  // What only falls starts at once.
  const cheaper = await announced(nawaina, owner, change(0, { taxi: 890_00 }));
  expect((await tablesAt(nawaina, owner)).inForce?.id).toBe(cheaper.id);
});

test('AC-3 a dearer table waits for midnight, the app says so, and a ride ordered before keeps its price', async () => {
  const { nawaina, owner, aleppo } = world;
  const khaled = await newCustomer(nawaina);
  expect((await homeOf(nawaina)).pricesRiseAt).toBeNull();
  const dearer = await announced(nawaina, owner, change(0, { taxi: 1_000_00 }), 'midnight');
  expect(dearer.startsAt).toBe(nextInSyria(0).toISOString());
  expect((await homeOf(nawaina)).pricesRiseAt).toBe(dearer.startsAt);
  const quote = await priceOf(nawaina, khaled, { to: chosen(aleppo.garage) });
  expect(quote.price).toBe(900_00);
  const { id } = good(await order(nawaina, khaled, quote.id)) as { id: string };

  // Midnight.
  await nawaina.query(`begin; set local session_replication_role = replica;
    update aleppo_tables set saved_at = clock_timestamp() - interval '1 second', starts_at = clock_timestamp() where id = '${dearer.id}'; commit;`);
  const other = await newCustomer(nawaina);
  expect((await priceOf(nawaina, other, { to: chosen(aleppo.garage) })).price).toBe(1_000_00);
  expect(good(await rideOf(nawaina, khaled, id)).price).toBe(900_00);
});

test('AC-3 the example on the page and the price in the app are the same number', async () => {
  const { nawaina, owner } = world;
  const khaled = await newCustomer(nawaina);
  const quote = await priceOf(nawaina, khaled, { to: HOUSE_FURTHER });
  const metres = quote.aleppo?.furtherMetres ?? 0;
  expect(metres).toBeGreaterThan(0);
  const { example, rises } = await exampleOf(nawaina, owner, draft, metres);
  expect(rises).toBe(false);
  expect(example).toEqual({
    pointPrice: quote.aleppo?.pointPrice,
    furtherPrice: quote.aleppo?.furtherPrice,
    price: quote.price,
  });
  // A half goes up, a little less goes down.
  for (const [further, price] of [
    [166, 900_00],
    [167, 910_00],
    [499, 910_00],
    [500, 920_00],
    [3_000, 990_00],
  ] as const) {
    expect((await exampleOf(nawaina, owner, draft, further)).example.price, `${further} m`).toBe(price);
  }
});

test('AC-3 the log and the history hold who, old and new, and nobody can edit a table', async () => {
  const { nawaina, owner } = world;
  const table = await announced(nawaina, owner, change(0, { taxi: 880_00 }));
  const [line] = await logged();
  expect(line).toMatchObject({ action: 'aleppo_approved', who: { id: owner.id } });
  expect(JSON.stringify(line)).toContain('90000');
  expect(JSON.stringify(line)).toContain('88000');
  expect((await tablesAt(nawaina, owner)).history[0]?.id).toBe(table.id);
  for (const change of [
    `update aleppo_points set taxi = 1000 where table_id = '${table.id}'`,
    `update aleppo_tables set penalty = 1000 where id = '${table.id}'`,
    `delete from aleppo_points where table_id = '${table.id}'`,
  ]) {
    await expect(nawaina.query(change)).rejects.toThrow();
  }
});

test('AC-3 one press that arrives three times announces one table', async () => {
  const { nawaina, owner } = world;
  const key = randomUUID();
  const before = (await tablesAt(nawaina, owner)).history.length;
  const answers = await Promise.all([1, 2, 3].map(() => announce(nawaina, owner, draft, 'now', key)));
  expect(answers.map(({ status }) => status)).toEqual([201, 201, 201]);
  expect((await tablesAt(nawaina, owner)).history).toHaveLength(before + 1);
});

test('AC-3 a press whose answer was lost gets it again, also when a point is no longer a place to choose', async () => {
  const { nawaina, owner, aleppo } = world;
  const key = randomUUID();
  const first = await announce(nawaina, owner, draft, 'now', key);
  const said = (await first.json()) as { table: { id: string } };
  const show = (state: string) =>
    nawaina.query('update landmarks set state = $2 where id = $1', [aleppo.garage.id, state]);
  await show('hidden');
  try {
    const again = await announce(nawaina, owner, draft, 'now', key);
    expect(again.status).toBe(201);
    expect(((await again.json()) as typeof said).table.id).toBe(said.table.id);
  } finally {
    await show('shown');
  }
});

test('AC-3 a point that was only moved is told before it is announced, and the log names it', async () => {
  const { nawaina, owner, aleppo } = world;
  await savedDoors(nawaina, owner, aleppo.garage.id, { place: HOUSE_FURTHER, doors: [] });
  try {
    const example = await exampleOf(nawaina, owner, draft, 0);
    expect(example.rises).toBe(true);
    expect(example.places[0]?.latitude).toBeCloseTo(HOUSE_FURTHER.latitude, 5);
    await announced(nawaina, owner, draft, 'midnight');
    const [line] = await logged();
    expect(line?.aleppo).toEqual([{ point: 'كراجات حلب', part: 'place', old: null, new: null }]);
  } finally {
    await savedDoors(nawaina, owner, aleppo.garage.id, { place: GARAGE, doors: [] });
  }
});

test('AC-4 a place that an older «حدود حلب» counted to Aleppo comes back with the service area', async () => {
  const { nawaina, owner } = world;
  const mosque = await addPlace(nawaina, owner, 'مسجد بين المدينتين', at(37.0461, 36.5861), 'mosque');
  await nawaina.query(`update landmarks set city = 'aleppo' where id = $1`, [mosque.id]);
  expect((await approveArea(nawaina, owner, 'serviceArea', SERVICE_AREA, 'midnight')).status).toBe(201);
  const [its] = await nawaina.query<{ city: string }>('select city from landmarks where id = $1', [
    mosque.id,
  ]);
  expect(its?.city).toBe('azaz');
  await nawaina.query(`begin; set local session_replication_role = replica;
    delete from city_areas where starts_at > clock_timestamp(); commit;`);
});

test('AC-3 wrong amounts, no point at all and a place of Azaz are refused, and only the owner changes prices', async () => {
  const { nawaina, owner } = world;
  const mosque = await addPlace(nawaina, owner, 'مسجد التجربة', at(37.0451, 36.5871), 'mosque');
  for (const [what, all] of [
    ['905', change(0, { taxi: 905_00 })],
    ['nothing', change(0, { taxi: 0 })],
    ['a penalty of 205', { ...draft, penalty: 205_00 }],
    ['no point', { ...draft, points: [] }],
    ['twice the same point', { ...draft, points: [...draft.points, ...draft.points.slice(0, 1)] }],
    ['a place of Azaz', { ...draft, points: [{ landmarkId: mosque.id, ...PRICES.garage }] }],
  ] as [string, Draft][]) {
    expect((await announce(nawaina, owner, all, 'midnight')).status, what).toBe(400);
  }
  const support = await openAccount(nawaina, 'support', 'رنا المجرّبة');
  expect((await announce(nawaina, support, draft)).status).toBe(403);
  expect((await drawAleppo(nawaina, support)).status).toBe(403);
});

test('AC-3 «حدود حلب» never touches the area of Azaz, and changed ones start at midnight at the earliest', async () => {
  const { nawaina, owner } = world;
  // From either side.
  const upToAzaz = [at(37.02, 36.14), at(37.26, 36.14), at(37.26, 36.55), at(37.02, 36.55)];
  expect((await drawAleppo(nawaina, owner, upToAzaz, 'midnight')).status).toBe(400);
  const downToAleppo = SERVICE_AREA.map((point) =>
    point.latitude === 36.5 ? { ...point, latitude: 36.2 } : point,
  );
  expect((await approveArea(nawaina, owner, 'serviceArea', downToAleppo, 'midnight')).status).toBe(400);

  const wider = ALEPPO.map((point) => (point.latitude === 36.29 ? { ...point, latitude: 36.3 } : point));
  expect((await refused(drawAleppo(nawaina, owner, wider))).body).toMatchObject({ reason: 'rises_now' });
  const before = (await homeOf(nawaina)).aleppo?.area;
  expect(before).toHaveLength(ALEPPO.length);
  expect((await drawAleppo(nawaina, owner, wider, 'midnight')).status).toBe(201);
  const home = await homeOf(nawaina);
  expect(home.aleppo?.area).toEqual(before);
  expect(home.pricesRiseAt).toBe(nextInSyria(0).toISOString());
  await nawaina.query(`begin; set local session_replication_role = replica;
    delete from city_areas where starts_at > clock_timestamp(); commit;`);
});

test('AC-7 INV-8 a line that says where Azaz ends is announced too, because getting out can cost more by it', async () => {
  const { nawaina, owner } = world;
  const wider = BORDER.map((point) => (point.longitude === 37.02 ? { ...point, longitude: 37.0 } : point));
  const smaller = SERVICE_AREA.map((point) =>
    point.longitude === 36.92 ? { ...point, longitude: 36.99 } : point,
  );
  for (const [kind, line] of [
    ['cityBorder', wider],
    ['serviceArea', smaller],
  ] as const) {
    expect((await refused(approveArea(nawaina, owner, kind, line))).body).toMatchObject({
      reason: 'rises_now',
    });
    expect((await approveArea(nawaina, owner, kind, line, 'midnight')).status).toBe(201);
    expect((await homeOf(nawaina)).pricesRiseAt).toBe(nextInSyria(0).toISOString());
    await nawaina.query(`begin; set local session_replication_role = replica;
      delete from city_areas where starts_at > clock_timestamp(); commit;`);
    expect((await homeOf(nawaina)).pricesRiseAt).toBeNull();
  }
  // The same line once more changes nothing.
  expect((await approveArea(nawaina, owner, 'cityBorder', BORDER)).status).toBe(201);
});

test('AC-2 a point that the owner moved costs its own price, also before the next table', async () => {
  const { nawaina, owner, aleppo } = world;
  const khaled = await newCustomer(nawaina);
  expect((await saveDoors(nawaina, owner, aleppo.garage.id, { place: IN_ALEPPO, doors: [] })).status).toBe(
    200,
  );
  try {
    const quote = await priceOf(nawaina, khaled, { to: chosen(aleppo.garage) });
    expect(quote).toMatchObject({
      price: 900_00,
      aleppo: { point: 'كراجات حلب', furtherMetres: 0 },
    });
    // The captain drives to where it is now.
    expect(quote.to.latitude).toBeCloseTo(IN_ALEPPO.latitude, 5);
  } finally {
    await saveDoors(nawaina, owner, aleppo.garage.id, { place: GARAGE, doors: [] });
  }
});
