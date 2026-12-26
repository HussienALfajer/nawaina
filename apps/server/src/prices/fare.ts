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
