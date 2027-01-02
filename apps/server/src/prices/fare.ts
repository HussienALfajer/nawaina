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

/**
 * RIDE-37 on the road to Aleppo: the share of the price that is driven, in whole tens, rounded down, at least the
 * minimum and never above the price. `aleppo_share` of the database says the same.
 */
export function shareOf(price: number, driven: number, whole: number, minimum: number): number {
  const share =
    Number((BigInt(price) * BigInt(driven)) / BigInt(Math.max(whole, 1)) / BigInt(BANKNOTE)) * BANKNOTE;
  return Math.min(price, Math.max(minimum, driven >= whole ? price : share));
}
