/** What a period costs one type of vehicle, in minor units. */
export type Rates = {
  opening: number;
  kmInside: number;
  kmOutside: number;
  minute: number;
  minimum: number;
};
export type Way = { metresInside: number; metresOutside: number; seconds: number };

/** MON-3: 10 SYP, the smallest banknote. */
export const BANKNOTE = 1_000;

/**
 * RIDE-5: the larger of the minimum and opening + metres inside + metres outside + seconds, each at its
 * rate, to the nearest 10 SYP, a half upwards. Everything is counted in 3,000ths of a minor unit, which
 * metres and seconds divide without a rest, and rounded once.
 */
export function fare(rates: Rates, { metresInside, metresOutside, seconds }: Way): number {
  const parts = 3_000n;
  const sum =
    BigInt(rates.opening) * parts +
    BigInt(rates.kmInside) * BigInt(metresInside) * 3n +
    BigInt(rates.kmOutside) * BigInt(metresOutside) * 3n +
    BigInt(rates.minute) * BigInt(seconds) * 50n;
  const banknote = BigInt(BANKNOTE);
  const rounded = ((2n * sum + parts * banknote) / (2n * parts * banknote)) * banknote;
  return Math.max(Number(rounded), rates.minimum);
}

/** RIDE-43: the kilometres beyond a point, to the nearest 10 SYP, a half upwards. `aleppo_price` says the same. */
export const furtherPrice = (furtherKm: number, furtherMetres: number): number =>
  Number((2n * BigInt(furtherMetres) * BigInt(furtherKm) + 1_000_000n) / 2_000_000n) * BANKNOTE;

/** Where a car is on the road between Azaz and Aleppo: in the city where the ride began, in the other one, or between. */
export type RoadPart = 'first' | 'between' | 'other';

/**
 * RIDE-37 on the road to Aleppo (D-098). In the other city the whole price. On the road between the two
 * the driven part and so many percent of the rest, because the captain left for all of it. Before the car has left the
 * first city the driven part, and at least what not coming costs. Never above the price. In whole tens, rounded down once.
 */
export function outOnTheRoad(
  price: number,
  {
    driven,
    whole,
    at,
    restPercent,
    atLeast,
  }: { driven: number; whole: number; at: RoadPart; restPercent: number; atLeast: number },
): number {
  if (at === 'other' || driven >= whole) return price;
  const percent = at === 'between' ? restPercent : 0;
  const parts = BigInt(driven) * 100n + BigInt(whole - driven) * BigInt(percent);
  const share = Number((BigInt(price) * parts) / (BigInt(whole) * 100n * BigInt(BANKNOTE))) * BANKNOTE;
  return Math.min(price, at === 'first' ? Math.max(atLeast, share) : share);
}
