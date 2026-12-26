// What the apps need to read a phone number (packages/mobile/lib/src/number.dart): the same metadata
// that the server reads, from the same package, as a table in Dart. `pnpm generate` writes it.
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { resolve } from 'node:path';
import { root } from './run.mjs';

const NAMES = resolve(root, 'packages/mobile/countries.ar.json');

/** The places in the data of one country (libphonenumber-js, version 4 of its metadata). */
const [CODE, GENERAL, LENGTHS, FORMATS, PREFIX, PARSING, TRANSFORM, LEADING, TYPES] = [
  0, 2, 3, 4, 5, 7, 8, 10, 11,
];
/** What stands between the groups of a number elsewhere is a space with us. */
const SEPARATORS = /[-x‐-―−ー－／ \u00ad\u200b\u2060\u3000()（）［］.[\]/~⁓∼～]+/g;

const text = (value) => {
  if (!value) return 'null';
  if (/'/.test(value)) throw new Error(`"${value}" does not fit into the table`);
  return `r'${value}'`;
};
const list = (values, write) => `[${values.map(write).join(', ')}]`;

export function numbersInDart() {
  const metadata = createRequire(resolve(root, 'apps/server/package.json'))(
    'libphonenumber-js/metadata.mobile.json',
  );
  if (metadata.version !== 4) throw new Error('The metadata of the phone numbers has another shape now');
  const names = JSON.parse(readFileSync(NAMES, 'utf8'));
  const unnamed = Object.keys(metadata.countries).filter((country) => !names[country]);
  if (unnamed.length > 0) throw new Error(`packages/mobile/countries.ar.json has no name for ${unnamed}`);

  const row = ([country, name]) => {
    const data = metadata.countries[country];
    if (!data) throw new Error(`There are no numbers for ${country} any more`);
    const [mobile, lengths] = data[TYPES]?.[1] ?? [];
    const format = ([pattern, national, leading, , , elsewhere]) => {
      const shown = (elsewhere || national).replaceAll(SEPARATORS, ' ').trim();
      return `(${text(pattern)}, ${text(shown)}, ${text(leading?.at(-1))})`;
    };
    return `  Country(
    '${country}',
    '${name}',
    code: '${data[CODE]}',
    general: ${text(data[GENERAL])},
    mobile: ${text(mobile)},
    lengths: ${list(data[LENGTHS], String)},
    mobileLengths: ${list(lengths ?? data[LENGTHS], String)},
    trunk: ${text(data[PREFIX])},
    prefix: ${text(data[PARSING] || data[PREFIX])},
    transform: ${text(data[TRANSFORM])},
    leading: ${text(data[LEADING])},
    formats: ${list(data[FORMATS] || [], format)},
  ),
`;
  };
  const shared = Object.entries(metadata.country_calling_codes).filter(([, { length }]) => length > 1);
  return `// Written by \`pnpm generate\` from the metadata of libphonenumber and packages/mobile/countries.ar.json.
// Do not edit.
import '../number.dart';

/// In the order in which the apps show them.
const countries = [
${Object.entries(names).map(row).join('')}];

/// Codes of more than one country, the one whose rules the others follow first.
const sharedCodes = {
${shared.map(([code, of]) => `  '${code}': ${list(of, (country) => `'${country}'`)},\n`).join('')}};
`;
}
