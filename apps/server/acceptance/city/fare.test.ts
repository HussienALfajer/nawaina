// S-010, AC-10 and AC-11: what a way costs. Sentences 9 and 10 of what the owner approved.
import { RATES } from '@nawaina/test-environment/city';
import * as fc from 'fast-check';
import { expect, test } from 'vitest';
import { fare } from '../../src/prices/fare.ts';

const SYP = 100;

test.each([
  ['3 km inside in 9 minutes', { metresInside: 3_000, metresOutside: 0, seconds: 540 }, 170],
  [
    '3 km inside and 4 km outside in 14 minutes',
    { metresInside: 3_000, metresOutside: 4_000, seconds: 840 },
    360,
  ],
  ['500 m in 2 minutes', { metresInside: 500, metresOutside: 0, seconds: 120 }, 100],
])('AC-10 RIDE-5: %s', (_, way, price) => {
  expect(fare(RATES, way)).toBe(price * SYP);
});

test('AC-10 half of 10 SYP goes upwards, and one unit less goes down', () => {
  const only = (opening: number) =>
    fare(
      { opening, kmInside: 0, kmOutside: 0, minute: 0, minimum: 10 * SYP },
      { metresInside: 0, metresOutside: 0, seconds: 0 },
    );
  expect(only(105_00)).toBe(110 * SYP);
  expect(only(104_99)).toBe(100 * SYP);
});

const amount = fc.integer({ min: 0, max: 50_000 });
const rates = fc.record({
  opening: amount,
  kmInside: amount,
  kmOutside: amount,
  minute: amount,
  minimum: fc.integer({ min: 1, max: 100 }).map((tens) => tens * 10 * SYP),
});
const way = fc.record({
  metresInside: fc.integer({ min: 0, max: 120_000 }),
  metresOutside: fc.integer({ min: 0, max: 120_000 }),
  seconds: fc.integer({ min: 0, max: 20_000 }),
});

/** The same sum with exact fractions of thousandths and sixtieths, written apart from our code. */
function exactly(of: typeof RATES, { metresInside, metresOutside, seconds }: Parameters<typeof fare>[1]) {
  type Fraction = [bigint, bigint];
  const plus = ([a, b]: Fraction, [c, d]: Fraction): Fraction => [a * d + c * b, b * d];
  const share = (rate: number, part: number, whole: bigint): Fraction => [BigInt(rate) * BigInt(part), whole];
  let sum: Fraction = [BigInt(of.opening), 1n];
  sum = plus(sum, share(of.kmInside, metresInside, 1000n));
  sum = plus(sum, share(of.kmOutside, metresOutside, 1000n));
  sum = plus(sum, share(of.minute, seconds, 60n));
  // The nearest 10 SYP, a half upwards: the whole part of x + ½.
  const [above, below] = plus([sum[0], sum[1] * 1000n], [1n, 2n]);
  const rounded = (above / below) * 1000n;
  return Number(rounded > BigInt(of.minimum) ? rounded : BigInt(of.minimum));
}

test('AC-11 for 2,000 random tariffs and ways the price keeps every promise', () => {
  fc.assert(
    fc.property(rates, way, way, (of, first, more) => {
      const price = fare(of, first);
      expect(price % (10 * SYP)).toBe(0);
      expect(price).toBeGreaterThanOrEqual(of.minimum);
      expect(price).toBe(exactly(of, first));
      for (const part of ['metresInside', 'metresOutside', 'seconds'] as const) {
        expect(fare(of, { ...first, [part]: first[part] + more[part] })).toBeGreaterThanOrEqual(price);
      }
    }),
    { numRuns: 2_000 },
  );
});
