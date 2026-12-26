// A phone number in one clean form (D-050). The apps do the same in Dart with a table made from the
// metadata used here (packages/mobile/lib/src/number.dart), and both are tested with the same examples.
import { type CountryCode, type PhoneNumber, parsePhoneNumberFromString } from 'libphonenumber-js/core';
import metadata from 'libphonenumber-js/metadata.mobile.json';

/**
 * `good`: a mobile number. `ask`: can exist, but is not known as one, such as a landline or a new range.
 * The others are certainly wrong or not complete.
 */
export type NumberState = 'good' | 'ask' | 'short' | 'long' | 'impossible';
export type CleanNumber = {
  is: NumberState;
  /** `+963944000123`, for `good` and `ask`. */
  number?: string;
  /** `+963 944 000 123` */
  shown?: string;
  /** `963` */
  countryCode?: string;
};

type CountryData = [string, string, string, number[], ...unknown[]];
const COUNTRIES = metadata.countries as unknown as Record<string, CountryData>;
const CODES = metadata.country_calling_codes as Record<string, string[]>;
/** Where the numbers of mobile phones are described in the data of a country. */
const TYPES = 11;

const digitsOf = (typed: string) =>
  typed
    .replace(/[٠-٩]/g, (digit) => String(digit.charCodeAt(0) - 0x660))
    .replace(/[۰-۹]/g, (digit) => String(digit.charCodeAt(0) - 0x6f0))
    .replace(/[^\d+]/g, '')
    .replace(/(?!^)\+/g, '')
    .replace(/^00/, '+');

const complete = (is: 'good' | 'ask', phone: PhoneNumber): CleanNumber => ({
  is,
  number: phone.number,
  shown: phone.formatInternational(),
  countryCode: phone.countryCallingCode,
});

/** What digits after a country code are worth, when they are no mobile number. */
function judge(countryCode: string, national: string, phone: PhoneNumber | undefined): CleanNumber {
  const countries = (CODES[countryCode] ?? [])
    .map((country) => COUNTRIES[country])
    .filter((data) => data !== undefined);
  const possible = countries.some((data) => new RegExp(`^(?:${data[2]})$`).test(national));
  if (phone && possible) return complete('ask', phone);
  const longest = Math.max(
    ...countries.flatMap((data) => {
      const mobile = (data[TYPES] as [unknown, [string, number[]?]?] | undefined)?.[1];
      return mobile?.[1] ?? data[3];
    }),
  );
  if (national.length < longest) return { is: 'short' };
  return { is: national.length > longest ? 'long' : 'impossible' };
}

function international(digits: string): CleanNumber {
  const countryCode = [1, 2, 3].map((length) => digits.slice(0, length)).find((code) => CODES[code]);
  if (!countryCode) return { is: digits.length < 3 ? 'short' : 'impossible' };
  const phone = parsePhoneNumberFromString(`+${digits}`, metadata);
  if (phone?.isValid()) return complete('good', phone);
  return judge(countryCode, phone?.nationalNumber ?? digits.slice(countryCode.length), phone);
}

/** Reads what somebody typed, in the country that they have chosen. */
export function cleanNumber(typed: string, country: string): CleanNumber {
  const digits = digitsOf(typed);
  if (digits.startsWith('+')) return international(digits.slice(1));
  if (!digits) return { is: 'short' };
  const countryCode = COUNTRIES[country]?.[0];
  if (!countryCode) throw new Error(`There is no country ${country}`);
  const phone = parsePhoneNumberFromString(digits, { defaultCountry: country as CountryCode }, metadata);
  if (phone?.isValid()) return complete('good', phone);
  // Many write the country code without anything before it.
  const whole = digits.startsWith('0') ? undefined : international(digits);
  if (whole?.is === 'good') return whole;
  const here = judge(countryCode, phone?.nationalNumber ?? digits.replace(/^0/, ''), phone);
  const wrong = here.is === 'long' || here.is === 'impossible';
  return wrong && whole && digits.startsWith(countryCode) ? whole : here;
}

/** The country code of a number that is already in its clean form and may exist; otherwise nothing. */
export function countryCodeOf(number: string): string | undefined {
  if (!/^\+[1-9]\d{6,14}$/.test(number)) return undefined;
  const clean = international(number.slice(1));
  return clean.number === number ? clean.countryCode : undefined;
}
