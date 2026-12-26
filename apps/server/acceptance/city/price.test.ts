// S-010, AC-12, AC-14 and AC-18: the price between two places, and at which moment which tariff
// counts. Sentences 9, 11 and 13 of what the owner approved.
import {
  approveArea,
  approveTariff,
  BORDER,
  emptyCity,
  nextInSyria,
  type Period,
  type Point,
  periods,
  RATES,
  SERVICE_AREA,
} from '@nawaina/test-environment/city';
import { afterAll, beforeAll, beforeEach, expect, test } from 'vitest';
import { fare } from '../../src/prices/fare.ts';
import { priceBetween } from '../../src/prices/price.ts';
import { refusal, startWorld, type World } from './world.ts';

let world: World;
beforeAll(async () => {
  world = await startWorld();
});
afterAll(() => world?.close());
beforeEach(() => emptyCity(world.nawaina));

const at = (longitude: number, latitude: number): Point => ({ longitude, latitude });
const HERE = at(37.0421743, 36.5854085);
const THERE = at(37.0517722, 36.5847925);
const MINUTE = 60_000;

const done = async (work: Promise<Response>) => {
  const answer = await work;
  const body = (await answer.json()) as Record<string, never>;
  expect(answer.status, JSON.stringify(body)).toBe(201);
  return body as { tariff: { id: string; startsAt: string }; area: { id: string } };
};
const areas = async (border = BORDER) => {
  await done(approveArea(world.nawaina, world.owner, 'serviceArea', SERVICE_AREA));
  await done(approveArea(world.nawaina, world.owner, 'cityBorder', border));
};
const price = (moment?: Date, from = HERE, to = THERE, vehicleType: 'taxi' | 'private' = 'taxi') =>
  priceBetween(world.city, { from, to, vehicleType, ...(moment && { at: moment }) });

test('AC-10 the price of a real way is that of its metres, seconds and vehicle type', async () => {
  await areas();
  const cheaper = { ...RATES, opening: 40_00, kmInside: 20_00 };
  await done(approveTariff(world.nawaina, world.owner, periods(RATES, RATES, cheaper)));
  const taxi = await price();
  const { metresInside, metresOutside, seconds } = taxi;
  expect(metresOutside).toBe(0);
  expect(metresInside).toBe(taxi.route.metres);
  expect(taxi.price).toBe(fare(RATES, { metresInside, metresOutside, seconds }));
  const own = await price(undefined, HERE, THERE, 'private');
  expect(own.price).toBe(fare(cheaper, { metresInside, metresOutside, seconds }));
  // MON-5: what made it can be named years later.
  expect(taxi.tariffId).toBeTruthy();
  expect(taxi.periodId).toBeTruthy();
});

test('AC-12 a way that leaves the city and comes back pays each part at its own rate', async () => {
  await done(approveArea(world.nawaina, world.owner, 'serviceArea', SERVICE_AREA));
  // A slot 180 m wide is cut out of the city, right across the middle of the way.
  const border = [
    at(37.02, 36.57),
    at(37.046, 36.57),
    at(37.046, 36.6),
    at(37.048, 36.6),
    at(37.048, 36.57),
    at(37.07, 36.57),
    at(37.07, 36.605),
    at(37.02, 36.605),
  ];
  await done(approveArea(world.nawaina, world.owner, 'cityBorder', border));
  await done(approveTariff(world.nawaina, world.owner));
  const { route, metresInside, metresOutside, seconds, price: paid } = await price();
  expect(metresInside + metresOutside).toBe(route.metres);

  // The same, by walking along the line in steps of about a metre.
  let [inside, outside] = [0, 0];
  route.line.slice(1).forEach((to, index) => {
    const from = route.line[index] as Point;
    const metres = Math.hypot(
      (to.longitude - from.longitude) * 111_320 * Math.cos((36.585 * Math.PI) / 180),
      (to.latitude - from.latitude) * 111_000,
    );
    const steps = Math.ceil(metres);
    for (let step = 0; step < steps; step += 1) {
      const longitude = from.longitude + ((to.longitude - from.longitude) * (step + 0.5)) / steps;
      if (longitude > 37.046 && longitude < 37.048) outside += metres / steps;
      else inside += metres / steps;
    }
  });
  expect(outside).toBeGreaterThan(100);
  expect(Math.abs(metresOutside - outside)).toBeLessThan(5);
  expect(Math.abs(metresInside - inside)).toBeLessThan(15);
  expect(paid).toBe(fare(RATES, { metresInside, metresOutside, seconds }));
});

test('AC-14 a tariff that starts at midnight: 23:59 has the old price, 00:00 the new one', async () => {
  await areas();
  const first = await done(approveTariff(world.nawaina, world.owner));
  const dearer = { ...RATES, opening: 150_00 };
  const second = await done(
    approveTariff(world.nawaina, world.owner, periods(dearer), 'midnight', first.tariff.id),
  );
  const midnight = nextInSyria(0);
  expect(second.tariff.startsAt).toBe(midnight.toISOString());
  const before = await price(new Date(midnight.getTime() - MINUTE));
  const after = await price(midnight);
  expect(before.tariffId).toBe(first.tariff.id);
  expect(after.tariffId).toBe(second.tariff.id);
  const { metresInside, metresOutside, seconds } = before;
  expect(before.price).toBe(fare(RATES, { metresInside, metresOutside, seconds }));
  expect(after.price).toBe(fare(dearer, { metresInside, metresOutside, seconds }));
  // Now is before midnight as well.
  expect((await price()).tariffId).toBe(first.tariff.id);
});

test('AC-14 «الأحد 06:00» is the next Sunday at six in Syria', async () => {
  const { tariff } = await done(approveTariff(world.nawaina, world.owner, periods(), 'sunday'));
  expect(tariff.startsAt).toBe(nextInSyria(6, 0).toISOString());
});

test('AC-14 the night begins at 22:00 and lasts over midnight until 06:00, by the hour of Syria', async () => {
  await areas();
  const night = { ...RATES, opening: 90_00 };
  await done(approveTariff(world.nawaina, world.owner, periods(RATES, night)));
  const evening = nextInSyria(22).getTime();
  const morning = nextInSyria(6).getTime();
  const way = await price(new Date(evening));
  const cost = (rates: typeof RATES) => fare(rates, way);
  expect(cost(night)).not.toBe(cost(RATES));
  for (const [moment, rates] of [
    [evening - MINUTE, RATES],
    [evening, night],
    [evening + 3 * 60 * MINUTE, night],
    [morning - 1, night],
    [morning, RATES],
  ] as const) {
    expect((await price(new Date(moment))).price, new Date(moment).toISOString()).toBe(cost(rates));
  }
});

test('AC-14 a period for one date wins over the daily one, on that date only', async () => {
  await areas();
  const feast = { ...RATES, opening: 120_00 };
  const four = nextInSyria(16).getTime();
  // Tomorrow or later, whatever the hour of this test is.
  const start = four + 24 * 60 * MINUTE;
  const date = new Date(start + 3 * 60 * MINUTE).toISOString().slice(0, 10);
  const evening: Period = {
    name: 'ليلة العيد',
    date,
    fromMinute: 16 * 60,
    toMinute: 24 * 60,
    rates: { taxi: feast, private: feast },
  };
  await done(approveTariff(world.nawaina, world.owner, [...periods(), evening]));
  const way = await price(new Date(start));
  const [usual, dearer] = [fare(RATES, way), fare(feast, way)];
  expect(dearer).not.toBe(usual);
  const DAY = 24 * 60 * MINUTE;
  for (const [moment, expected] of [
    [start - MINUTE, usual],
    [start, dearer],
    [start + 8 * 60 * MINUTE - 1, dearer],
    [start + 8 * 60 * MINUTE, usual],
    [start - DAY, usual],
    [start + DAY, usual],
  ] as const) {
    expect((await price(new Date(moment))).price, new Date(moment).toISOString()).toBe(expected);
  }
});

test('AC-18 outside the service area, without a tariff or without a way there is no number', async () => {
  const outside = at(36.91, 36.495);
  // Nothing was approved yet.
  const empty = [await refusal(price())];
  await areas();
  empty.push(await refusal(price()));
  await done(approveTariff(world.nawaina, world.owner));
  await price();
  const away = [
    await refusal(price(undefined, HERE, outside)),
    await refusal(price(undefined, outside, THERE)),
  ];
  expect(away.map(({ code }) => code)).toEqual(['outside_service_area', 'outside_service_area']);
  await world.routing.stop();
  try {
    empty.push(await refusal(price()));
  } finally {
    await world.routing.start();
  }
  // Without a service area nobody can be inside it.
  expect(empty.map(({ code }) => code)).toEqual(['outside_service_area', 'no_route', 'no_route']);
  for (const { says } of [...away, ...empty]) expect(says).not.toMatch(/\d/);
});
