// S-010: what its reviews found and the acceptance criteria do not name one by one.
import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import {
  approveArea,
  approveTariff,
  BORDER,
  emptyCity,
  type Point,
  periods,
  RATES,
  SERVICE_AREA,
} from '@nawaina/test-environment/city';
import { send } from '@nawaina/test-environment/staff';
import { afterAll, beforeAll, beforeEach, expect, test } from 'vitest';
import { startWorld, type World } from '../acceptance/city/world.ts';
import { priceBetween } from '../src/prices/price.ts';
import { compare } from '../src/prices/tariff.ts';

let world: World;
beforeAll(async () => {
  world = await startWorld();
});
afterAll(() => world?.close());
beforeEach(() => emptyCity(world.nawaina));

const ask = async <Answer>(method: 'GET' | 'POST' | 'PUT', path: string, body?: object) => {
  const { cookie } = world.owner;
  const answer = await send(world.nawaina, method, `admin/${path}`, { cookie, ...(body && { body }) });
  const said = await answer.json();
  expect(answer.ok, JSON.stringify(said)).toBe(true);
  return said as Answer;
};
const approve = async (answer: Promise<Response>) => {
  const said = await answer;
  expect(said.status, await said.clone().text()).toBe(201);
};

test('AC-15 a period that lies over two others is compared with both', () => {
  const [day, night] = periods(RATES, { ...RATES, opening: 90_00 });
  if (!day || !night) throw new Error('no periods');
  // As after «احذف هذه الفترة» on the day: the night takes all its hours, and the day becomes dearer.
  const { rides, largeChanges } = compare([day, night], [{ ...night, fromMinute: 0, toMinute: 1440 }], 30);
  expect(rides[0]).toMatchObject({ vehicleType: 'taxi', ride: 'inside', old: 160_00, new: 200_00 });
  expect(largeChanges).toEqual([
    { period: 0, vehicleType: 'taxi', amount: 'opening', old: 50_00, new: 90_00 },
  ]);
  expect(compare([day, night], [day, night], 30).largeChanges).toEqual([]);
});

test('INV-8 a border drawn by hand and then pulled outwards raises nothing', async () => {
  await approve(approveArea(world.nawaina, world.owner, 'serviceArea', SERVICE_AREA));
  await approve(approveTariff(world.nawaina, world.owner));
  // A hand on a map gives as many decimals as a computer has.
  const byHand = BORDER.map(({ longitude, latitude }, at) => ({
    longitude: longitude + 0.000123456789012 * (at + 1),
    latitude: latitude - 0.000098765432109 * (at + 1),
  }));
  await approve(approveArea(world.nawaina, world.owner, 'cityBorder', byHand));
  const { cityBorder } = await ask<{ cityBorder: { inForce: { points: Point[] } } }>('GET', 'areas');
  const points = cityBorder.inForce.points.map((point, at) =>
    at === 2 ? { longitude: point.longitude + 0.01, latitude: point.latitude + 0.01 } : point,
  );
  const preview = await ask<{ rises: boolean; problem: unknown }>('POST', 'areas/preview', {
    kind: 'cityBorder',
    points,
  });
  expect(preview).toMatchObject({ problem: null, rises: false });
  await approve(approveArea(world.nawaina, world.owner, 'cityBorder', points, 'now'));
});

test('AC-15 the first border already shows the example ride, without an old price', async () => {
  await approve(approveArea(world.nawaina, world.owner, 'serviceArea', SERVICE_AREA));
  await approve(approveTariff(world.nawaina, world.owner));
  const preview = await ask<{ example: unknown }>('POST', 'areas/preview', {
    kind: 'cityBorder',
    points: BORDER,
  });
  expect(preview.example).toMatchObject({ old: null, new: expect.any(Number) });
});

test('what waits is named, however much was approved after it', async () => {
  const { nawaina, owner } = world;
  await approve(approveArea(nawaina, owner, 'serviceArea', SERVICE_AREA));
  await approve(approveTariff(nawaina, owner, periods(), 'sunday'));
  await approve(approveArea(nawaina, owner, 'cityBorder', BORDER, 'sunday'));
  for (let count = 0; count < 21; count += 1) {
    await approve(approveTariff(nawaina, owner));
    await approve(approveArea(nawaina, owner, 'cityBorder', BORDER));
  }
  type Read = { waiting: { startsAt: string }[]; history: unknown[] };
  const tariffs = await ask<Read>('GET', 'tariffs');
  expect(tariffs.waiting).toHaveLength(1);
  expect(tariffs.history).toHaveLength(20);
  const { cityBorder } = await ask<{ cityBorder: Read }>('GET', 'areas');
  expect(cityBorder.waiting).toHaveLength(1);
  const { starts } = await ask<{ starts: { sunday: string } }>('POST', 'tariffs/preview', {
    periods: periods(),
  });
  expect(tariffs.waiting[0]?.startsAt).toBe(starts.sunday);
});

test('«صحيح» on an old page keeps the name that somebody else gave meanwhile', async () => {
  const place = await ask<{ id: string }>('POST', 'landmarks', {
    ...{ name: 'الدوار', nicknames: [], type: 'landmark' },
    ...{ longitude: 37.045, latitude: 36.587 },
  });
  await ask('PUT', `landmarks/${place.id}`, { name: 'دوار الساعة', nicknames: ['الساعة'], state: 'shown' });
  const answer = await ask('PUT', `landmarks/${place.id}`, { state: 'shown' });
  expect(answer).toMatchObject({ name: 'دوار الساعة', nicknames: ['الساعة'], type: 'landmark' });
});

test('AC-12 a road that is driven there and back inside the city counts twice', async () => {
  await approve(approveArea(world.nawaina, world.owner, 'serviceArea', SERVICE_AREA));
  await approve(approveArea(world.nawaina, world.owner, 'cityBorder', BORDER));
  await approve(approveTariff(world.nawaina, world.owner));
  const line = [
    [37.03, 36.58],
    [37.05, 36.58],
    [37.04, 36.58],
    [37.04, 36.59],
  ];
  const routing = createServer((_, response) => {
    const route = { distance: 3_800, duration: 480, geometry: { coordinates: line }, legs: [] };
    response.end(JSON.stringify({ code: 'Ok', routes: [route] }));
  });
  await new Promise<void>((ready) => routing.listen(0, '127.0.0.1', ready));
  try {
    const { port } = routing.address() as AddressInfo;
    const price = await priceBetween(
      { db: world.db, routingUrl: `http://127.0.0.1:${port}` },
      {
        from: { longitude: 37.03, latitude: 36.58 },
        to: { longitude: 37.04, latitude: 36.59 },
        vehicleType: 'taxi',
      },
    );
    expect(price).toMatchObject({ metresInside: 3_800, metresOutside: 0 });
  } finally {
    routing.close();
  }
});
