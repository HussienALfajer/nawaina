// S-006: what the source promises, compared with the approved spec and the approved symbol.
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

const root = resolve(import.meta.dirname, '../../..');
const read = (file: string) => readFileSync(resolve(root, file), 'utf8').replaceAll('\r\n', '\n');
type Colours = Record<string, { day: string; night: string }>;
type Pairs = Record<string, { text?: string[]; marks?: string[] }>;
const source = async () => (await import('../src/look.ts')) as { colours: Colours; pairs: Pairs };

/** The table of the approved spec: names, day, night. */
function approvedColours(): Colours {
  const spec = read('docs/specs/M0.3-design-system.md');
  const table = spec.slice(spec.indexOf('### Colours'), spec.indexOf('### Type, spacing'));
  const rows = [...table.matchAll(/^\| (`.+?) \| (.+?) \| (.+?) \|/gm)];
  return Object.fromEntries(
    rows.flatMap(([, names = '', day = '', night = '']) => {
      const ids = [...names.matchAll(/`(\w+)`/g)].map(([, id]) => id as string);
      const values = (cell: string) =>
        cell.split(/,\s*/).map((value) => {
          const [, hex, alpha] = /`(#[0-9A-F]{6})`(?: at (\d+)%)?/.exec(value) ?? [];
          return hex
            ? hex +
                (alpha
                  ? Math.round(Number(alpha) * 2.55)
                      .toString(16)
                      .toUpperCase()
                  : '')
            : 'none';
        });
      const [days, nights] = [values(day), night === 'same' ? values(day) : values(night)];
      return ids.map((id, index) => [id, { day: days[index] ?? '', night: nights[index] ?? '' }]);
    }),
  );
}

const channel = (value: number) => (value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4);
const luminance = (hex: string) => {
  const [r = 0, g = 0, b = 0] = [1, 3, 5].map((at) =>
    channel(Number.parseInt(hex.slice(at, at + 2), 16) / 255),
  );
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
const contrast = (one: string, other: string) => {
  const [light = 0, dark = 0] = [luminance(one), luminance(other)].sort((a, b) => b - a);
  return (light + 0.05) / (dark + 0.05);
};

describe('the source of the look', () => {
  it('AC-1 has every colour of the approved spec, by day and by night', async () => {
    const approved = approvedColours();
    expect(Object.keys(approved).length).toBeGreaterThan(45);
    const { colours } = await source();
    for (const [name, value] of Object.entries(approved)) {
      const { day, night } = colours[name] ?? {};
      expect({ day: day ?? 'none', night: night ?? 'none' }, name).toEqual(value);
    }
  });

  it('AC-7 lets text stand only where it reaches 4.5, and marks with a meaning where they reach 3', async () => {
    const { colours, pairs } = await source();
    let checked = 0;
    for (const [ground, { text = [], marks = [] }] of Object.entries(pairs)) {
      for (const [names, least] of [
        [text, 4.5],
        [marks, 3],
      ] as const) {
        for (const name of names) {
          for (const time of ['day', 'night'] as const) {
            const [one, other] = [colours[name]?.[time], colours[ground]?.[time]];
            expect(
              contrast(one ?? '', other ?? ''),
              `${name} on ${ground} by ${time}`,
            ).toBeGreaterThanOrEqual(least);
            checked += 1;
          }
        }
      }
    }
    expect(checked).toBeGreaterThan(80);
  });
});

/** The points of a drawing, whatever language it is written in. */
const numbers = (text: string) => (text.match(/-?\d+(?:\.\d+)?/g) ?? []).map(Number);

describe('the noon', () => {
  const svg = read('packages/brand/logo/svg/nawaina-symbol-black.svg');
  const [body = ''] = [...svg.matchAll(/ d="([^"]+)"/g)].map(([, d]) => d as string);
  // Its corners and the ends of its curves, in order.
  const curves = [...body.matchAll(/C([^A-Z]+)/g)].map(([, points = '']) => numbers(points));

  it.each(['packages/web/src', 'packages/mobile/lib'])(
    'AC-10 is the approved symbol in %s',
    async (folder) => {
      const { globSync } = await import('node:fs');
      const holders = globSync(`${folder}/**/*.{ts,tsx,dart}`, { cwd: root }).filter((file) =>
        read(file).includes('423.96'),
      );
      expect(holders, 'the files that hold the symbol').toHaveLength(1);
      const text = read(holders[0] as string);
      const drawn = numbers(text.slice(text.indexOf('399.15')));
      let at = 0;
      for (const curve of curves) {
        const found = drawn.findIndex(
          (_, index) => index >= at && curve.every((value, offset) => drawn[index + offset] === value),
        );
        expect(found, `the curve ${curve.join(' ')}`).toBeGreaterThanOrEqual(at);
        at = found + curve.length;
      }
      expect(curves.length).toBeGreaterThan(15);
    },
  );
});

describe('the launch screen of the mobile apps', () => {
  it.each(['captain', 'customer'])('AC-1 of the %s app has the background of the setting', (app) => {
    const res = `apps/${app}/android/app/src/main/res`;
    const colour = (folder: string, name: string) =>
      new RegExp(`<color name="${name}">(#\\w+)</color>`).exec(read(`${res}/${folder}/colors.xml`))?.[1];
    const styles = read(`${res}/values/styles.xml`);
    // Before Flutter draws, and behind it.
    const names = [...styles.matchAll(/<item name="android:windowBackground">@color\/(\w+)<\/item>/g)].map(
      ([, name]) => name as string,
    );
    expect(names).toHaveLength(2);
    for (const name of names) {
      expect(colour('values', name)).toBe('#F2F4F5');
      expect(colour('values-night', name)).toBe('#16151B');
    }
  });
});
