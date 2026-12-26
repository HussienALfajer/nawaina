// What the keyboards of people here type into a field for numbers.

/** An Arabic keyboard has ٠ to ٩ or ۰ to ۹. */
export const latin = (typed: string): string =>
  typed.replace(/[٠-٩۰-۹]/g, (digit) => String((digit.codePointAt(0) ?? 0) % 16));

export const digitsOf = (typed: string, most: number): string =>
  latin(typed).replace(/\D/g, '').slice(0, most);

/**
 * What of it can be a number with up to two places after the point. A comma stands between
 * thousands, as we write it ourselves: read as a point, 1,850 would become 1.85.
 */
export const decimalOf = (typed: string, most: number): string => {
  const [, whole = '', part] =
    /^(\d*)(\.\d{0,2})?/.exec(
      latin(typed)
        .replace(/٫/g, '.')
        .replace(/[^\d.]/g, ''),
    ) ?? [];
  return whole.slice(0, most) + (part ?? '');
};
