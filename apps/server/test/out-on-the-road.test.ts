// D-098: what getting out on the road to Aleppo costs, with the numbers that the owner approved.
import { expect, test } from 'vitest';
import { outOnTheRoad, type RoadPart } from '../src/prices/fare.ts';

const WHOLE = 44_800;
const out = (driven: number, at: RoadPart, { price = 900_00, restPercent = 50, atLeast = 200_00 } = {}) =>
  outOnTheRoad(price, { driven, whole: WHOLE, at, restPercent, atLeast });

test('the table of the owner: 200 in Azaz, 550 after 10 km, 670 in the middle, 900 in Aleppo', () => {
  expect(out(200, 'first')).toBe(200_00);
  expect(out(10_000, 'between')).toBe(550_00);
  expect(out(WHOLE / 2, 'between')).toBe(670_00);
  expect(out(30_000, 'other')).toBe(900_00);
  // Before the car has left Azaz the driven part counts as soon as it is more than the 200.
  expect(out(15_000, 'first')).toBe(300_00);
});

test('it is whole tens, never above the price, and never falls while the car drives on', () => {
  for (const price of [150_00, 900_00, 1_100_00, 930_00]) {
    for (const restPercent of [0, 33, 50, 100]) {
      for (const at of ['first', 'between'] as const) {
        let before = 0;
        for (let driven = 0; driven <= WHOLE + 2_000; driven += 700) {
          const costs = out(driven, at, { price, restPercent });
          expect(costs % 10_00).toBe(0);
          expect(costs).toBeGreaterThanOrEqual(before);
          if (at === 'first') expect(costs).toBeGreaterThanOrEqual(Math.min(price, 200_00));
          expect(costs).toBeLessThanOrEqual(price);
          before = costs;
        }
        expect(before).toBe(price);
      }
    }
  }
});

test('with half of the rest, leaving the first city never makes it cheaper', () => {
  for (const driven of [0, 500, 2_700, 12_000, 40_000]) {
    expect(out(driven, 'between')).toBeGreaterThanOrEqual(out(driven, 'first'));
  }
});

test('all of the rest is the whole price, and nothing of it the driven part', () => {
  expect(out(20_000, 'between', { restPercent: 100 })).toBe(900_00);
  expect(out(20_000, 'between', { restPercent: 0 })).toBe(400_00);
});
