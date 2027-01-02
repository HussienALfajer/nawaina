// S-029, AC-1, AC-2 and AC-4: what the road to Aleppo costs, in both directions, and what nobody sells. Sentences 15
// and 17 of what the owner approved.
import {
  addPlace,
  chosen,
  FURTHER_KM,
  GARAGE,
  HOUSE_BEFORE,
  HOUSE_BETWEEN,
  HOUSE_FURTHER,
  IN_ALEPPO,
  MIDDLE,
  PRICES,
  priceOf,
  quoteOf,
  VILLAGE,
} from '@nawaina/test-environment/aleppo';
import { at, type Customer, HERE, newCustomer, type Point, THERE } from '@nawaina/test-environment/rides';
import { afterAll, beforeAll, expect, test } from 'vitest';
import { type AleppoWorld, startAleppo } from './world.ts';

let world: AleppoWorld;
let khaled: Customer;
beforeAll(async () => {
  world = await startAleppo();
  khaled = await newCustomer(world.nawaina);
}, 120_000);
afterAll(() => world?.close());

/** How much further a door is than a point, by the routing server itself. */
const furtherThan = async (point: Point, door: Point) =>
  (await world.way(MIDDLE, door)).metres - (await world.way(MIDDLE, point)).metres;

test('AC-1 900 from every door of Azaz to «كراجات حلب», and 900 from there to every door', async () => {
  const garage = chosen(world.aleppo.garage);
  for (const door of [HERE, THERE, VILLAGE]) {
    const there = await priceOf(world.nawaina, khaled, { from: door, to: garage });
    expect(there).toMatchObject({
      price: PRICES.garage.taxi,
      way: 'to_aleppo',
      aleppo: { point: 'كراجات حلب', pointPrice: PRICES.garage.taxi, furtherMetres: 0, furtherPrice: 0 },
      cash: { price: PRICES.garage.taxi, due: PRICES.garage.taxi },
    });
    const back = await priceOf(world.nawaina, khaled, { from: garage, to: door });
    expect(back).toMatchObject({ price: PRICES.garage.taxi, way: 'from_aleppo' });
  }
  const own = await priceOf(world.nawaina, khaled, { to: garage, vehicleType: 'private' });
  expect(own.price).toBe(PRICES.garage.private);
  // Inside Azaz nothing changed.
  expect(await priceOf(world.nawaina, khaled, { to: THERE })).toMatchObject({
    ...{ way: 'azaz', aleppo: null },
    price: world.cost(await world.way(HERE, THERE)),
  });
});

test('AC-1 a door 3 km further costs 990 and says both parts; one before the point costs 900', async () => {
  const metres = await furtherThan(GARAGE, HOUSE_FURTHER);
  expect(Math.abs(metres - 3_000)).toBeLessThan(160);
  expect(await priceOf(world.nawaina, khaled, { to: HOUSE_FURTHER })).toMatchObject({
    price: 990_00,
    aleppo: { point: 'كراجات حلب', pointPrice: 900_00, furtherMetres: metres, furtherPrice: 90_00 },
  });
  expect(await furtherThan(GARAGE, HOUSE_BEFORE)).toBeLessThan(-1_000);
  expect(await priceOf(world.nawaina, khaled, { to: HOUSE_BEFORE })).toMatchObject({
    price: 900_00,
    aleppo: { point: 'كراجات حلب', furtherMetres: 0, furtherPrice: 0 },
  });
});

test('AC-1 a new map that measures the road to a point anew makes no door dearer', async () => {
  const before = await priceOf(world.nawaina, khaled, { to: HOUSE_FURTHER });
  // As if the map of the day of the table had known a way that is 2 km shorter.
  const measured = (by: number) =>
    world.nawaina.query(`
      alter table aleppo_points disable trigger user;
      update aleppo_points set metres = metres + ${by};
      alter table aleppo_points enable trigger user`);
  await measured(-2_000);
  try {
    expect((await priceOf(world.nawaina, khaled, { to: HOUSE_FURTHER })).price).toBe(before.price);
  } finally {
    await measured(2_000);
  }
});

test('AC-2 between two points the nearest one by road counts', async () => {
  const { garage, university, airport } = world.aleppo;
  const roads = await Promise.all(
    [garage, university, airport].map(async (point) => (await world.way(point, HOUSE_BETWEEN)).metres),
  );
  // A house that would belong to another point if it went by the map.
  const nearest = roads.indexOf(Math.min(...roads));
  expect(nearest).toBe(1);
  const further = Math.max(0, await furtherThan(university, HOUSE_BETWEEN));
  const wanted = PRICES.university.taxi + Math.round((further * FURTHER_KM) / 1_000 / 10_00) * 10_00;
  expect(await priceOf(world.nawaina, khaled, { to: HOUSE_BETWEEN })).toMatchObject({
    price: wanted,
    aleppo: { point: 'جامعة حلب', pointPrice: PRICES.university.taxi, furtherMetres: further },
  });
});

test('AC-2 the same door always gets the same price, in both directions, wherever in Azaz somebody stands', async () => {
  for (const door of [HOUSE_BEFORE, HOUSE_BETWEEN, HOUSE_FURTHER]) {
    const prices = await Promise.all(
      [HERE, THERE, VILLAGE].flatMap((azaz) => [
        priceOf(world.nawaina, khaled, { from: azaz, to: door }),
        priceOf(world.nawaina, khaled, { from: door, to: azaz }),
      ]),
    );
    expect(new Set(prices.map(({ price }) => price)).size).toBe(1);
    expect(new Set(prices.map(({ aleppo }) => JSON.stringify(aleppo))).size).toBe(1);
  }
});

test('AC-4 inside Aleppo, and from Aleppo to somewhere else, the server sells nothing', async () => {
  const garage = chosen(world.aleppo.garage);
  const nowhere = at(37.1, 36.4);
  for (const [from, to] of [
    [garage, IN_ALEPPO],
    [garage, chosen(world.aleppo.university)],
    [garage, nowhere],
    [nowhere, garage],
    [HERE, nowhere],
  ] as const) {
    expect(await quoteOf(world.nawaina, khaled, { from, to })).toMatchObject({
      status: 409,
      body: { code: 'outside_service_area' },
    });
  }
});

test('AC-4 whoever sends the ID of a point with the place of another house pays for neither trick', async () => {
  const { nawaina, aleppo } = world;
  // The place of the list counts, not the one that the phone sends with it.
  const trick = { ...chosen(aleppo.garage), ...HOUSE_FURTHER };
  const quote = await priceOf(nawaina, khaled, { to: trick });
  expect(quote).toMatchObject({ price: PRICES.garage.taxi, to: { name: 'كراجات حلب' } });
  expect(quote.to.longitude).toBeCloseTo(aleppo.garage.longitude, 5);
  // A name that somebody types makes no point of it.
  const typed = await priceOf(nawaina, khaled, { to: { ...HOUSE_FURTHER, name: 'كراجات حلب' } });
  expect(typed.price).toBe(990_00);
});

test('AC-1 a place of the list that is no point costs what its road says', async () => {
  const { nawaina, owner } = world;
  const shop = await addPlace(nawaina, owner, 'سوق التجربة في حلب', HOUSE_FURTHER, 'market');
  expect((await priceOf(nawaina, khaled, { to: chosen(shop) })).price).toBe(990_00);
});
