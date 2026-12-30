/** Digits as anybody types them, Arabic ones too, with a plus only at the front. */
export const digitsOf = (typed: string): string =>
  typed
    .replace(/[٠-٩]/g, (digit) => String(digit.charCodeAt(0) - 0x660))
    .replace(/[۰-۹]/g, (digit) => String(digit.charCodeAt(0) - 0x6f0))
    .replace(/[^\d+]/g, '')
    .replace(/(?!^)\+/g, '');

/** As it is dialled here, or with the code of another country. */
const SYRIAN = /^(?:0|00963|\+963|963)?(9\d{8})$/;

/**
 * The clean form that the server asks for, or nothing while the number is not complete. Whether it is a
 * mobile number in its country, the server decides.
 */
export function cleanNumber(typed: string): string | undefined {
  const digits = digitsOf(typed);
  const here = SYRIAN.exec(digits)?.[1];
  if (here) return `+963${here}`;
  const abroad = digits.replace(/^00/, '+');
  return /^\+(?!963)[1-9]\d{7,14}$/.test(abroad) ? abroad : undefined;
}

/** `0944 000 123`, or the code of the country with everything after it. */
export function groupsOf(digits: string): string[] {
  if (digits.startsWith('+') || digits.startsWith('00')) return [digits];
  return [digits.slice(0, 4), digits.slice(4, 7), digits.slice(7)].filter(Boolean);
}
