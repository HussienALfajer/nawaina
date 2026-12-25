// The files that the applications take their look from. `pnpm generate` writes them, and the check
// compares them with what is committed.
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { colours, corner, motion, noon, pairs, size, space, type, typeface } from './look.ts';
import { icons, type Line, type Shape, symbol, wave } from './shapes.ts';

const FONT = fileURLToPath(new URL('../font/', import.meta.url));
const ICONS = fileURLToPath(new URL('../icons/', import.meta.url));
const NOTE = 'Written by `pnpm generate --only look` from packages/brand. Do not edit.';
const APPS = ['captain', 'customer'];

const each = <Value>(values: Record<string, Value>, line: (name: string, value: Value) => string) =>
  Object.entries(values).map(([name, value]) => line(name, value));
const kebab = (name: string) => name.replace(/[A-Z]/g, (letter) => `-${letter.toLowerCase()}`);

function css(): string {
  const colour = (time: 'day' | 'night', only: (day: string, night: string) => boolean) =>
    each(colours, (name, value) => {
      if (!only(value.day, value.night)) return '';
      return `--${kebab(name)}: ${value[time] === 'none' ? 'transparent' : value[time]};`;
    }).filter(Boolean);
  const variables = [
    'color-scheme: light dark;',
    ...colour('day', () => true),
    `--typeface: ${typeface.name}, system-ui, "Segoe UI", Tahoma, sans-serif;`,
    ...each(
      type,
      (name, { size, weight, line }) =>
        `--type-${kebab(name)}: ${weight} ${size / 16}rem/${line} var(--typeface);`,
    ),
    ...each(space, (name, value) => `--space-${name}: ${value}px;`),
    ...each(corner, (name, value) => `--corner-${name}: ${value}px;`),
    ...each(size, (name, value) => `--size-${kebab(name)}: ${value}px;`),
    ...each(motion, (name, value) => `--motion-${kebab(name)}: ${value}ms;`),
    `--noon-curve: cubic-bezier(${noon.curve.join(', ')});`,
    `--noon-half: ${noon.half}px;`,
  ];
  const [from, to] = noon.stay.map((share) => `${share * 100}%`);
  const lines = (list: string[], indent: string) => list.map((line) => `${indent}${line}\n`).join('');
  return `/* ${NOTE} */
@font-face {
  font-family: ${typeface.name};
  src: url("../../../brand/font/${typeface.web}") format("woff2");
  font-weight: 400 700;
  /* Text is read in another typeface until this one has arrived. */
  font-display: swap;
}

:root {
${lines(variables, '  ')}}

@media (prefers-color-scheme: dark) {
  :root {
${lines(
  colour('night', (day, night) => day !== night),
  '    ',
)}  }
}

@keyframes noon-fill {
  0%, 100% { transform: translateY(${noon.empty}px); }
  ${from}, ${to} { transform: translateY(${noon.full}px); }
}

@keyframes noon-wave {
  to { transform: translateX(${noon.wave.length}px); }
}
`;
}

function typeScript(): string {
  const { width, height, path } = symbol();
  return `// ${NOTE}

/** The noon, with rule "evenodd". */
export const symbol = {
  width: ${width},
  height: ${height},
  path: '${path}',
} as const;

/** The yellow that rises in it. */
export const wave = '${wave().path}';

/** Lines of 1.5 on a square of 24. */
export const icons = {
${each(icons(), (name, icon) => `  '${name}': '${icon.path}',\n`).join('')}} as const;
`;
}

const dartColour = (hex: string) =>
  hex === 'none' ? 'Color(0x00000000)' : `Color(0x${hex.slice(7) || 'FF'}${hex.slice(1, 7)})`;

function dartLine({ to, at }: Line): string {
  switch (to) {
    case 'M':
      return `moveTo(${at.join(', ')})`;
    case 'L':
      return `lineTo(${at.join(', ')})`;
    case 'C':
      return `cubicTo(${at.join(', ')})`;
    case 'Q':
      return `quadraticBezierTo(${at.join(', ')})`;
    case 'A': {
      const [rx, ry, turn, large, sweep, x, y] = at;
      return `arcToPoint(const Offset(${x}, ${y}), radius: const Radius.elliptical(${rx}, ${ry}), rotation: ${turn}, largeArc: ${large === 1}, clockwise: ${sweep === 1})`;
    }
    case 'Z':
      return 'close()';
  }
}
const dartPath = ({ lines }: Shape) => `Path()\n${lines.map((line) => `    ..${dartLine(line)}`).join('\n')}`;

function dart(): string {
  const names = Object.keys(colours);
  const { width, height, ...noonShape } = symbol();
  const set = (time: 'day' | 'night') =>
    `  static const ${time} = LookColours(\n${each(colours, (name, value) => `    ${name}: ${dartColour(value[time])},\n`).join('')}  );`;
  const pairList = Object.entries(pairs).flatMap(([ground, { text = [], marks = [] }]) => [
    ...text.map((name) => `    (${name}, ${ground}, isText: true),\n`),
    ...marks.map((name) => `    (${name}, ${ground}, isText: false),\n`),
  ]);
  return `// ${NOTE}
import 'package:flutter/animation.dart';
import 'package:flutter/painting.dart';

class LookColours {
  const LookColours({
${names.map((name) => `    required this.${name},\n`).join('')}  });

${set('day')}

${set('night')}

${names.map((name) => `  final Color ${name};\n`).join('')}
  /// What may be drawn on which area. The tests of the pieces refuse every other pair.
  List<(Color, Color, {bool isText})> get pairs => [
${pairList.join('')}  ];
}

abstract final class LookType {
${each(
  type,
  (name, { size, weight, line }) =>
    `  static const ${name} = TextStyle(fontFamily: _family, package: _package, fontSize: ${size}, fontWeight: FontWeight.w${weight}, height: ${line}, leadingDistribution: TextLeadingDistribution.even);\n`,
).join('')}
  static const _family = '${typeface.name}';
  static const _package = 'nawaina_mobile';
}

abstract final class LookSpace {
${each(space, (name, value) => `  static const double ${name} = ${value};\n`).join('')}}

abstract final class LookCorner {
${each(corner, (name, value) => `  static const ${name} = Radius.circular(${value});\n`).join('')}}

abstract final class LookSize {
${each(size, (name, value) => `  static const double ${name} = ${value};\n`).join('')}}

abstract final class LookMotion {
${each(motion, (name, value) => `  static const ${name} = Duration(milliseconds: ${value});\n`).join('')}}

/// How the noon fills, in the units of its drawing.
abstract final class LookNoon {
  static const size = Size(${width}, ${height});
  static const double empty = ${noon.empty};
  static const double full = ${noon.full};
  static const double half = ${noon.half};
  static const double arrives = ${noon.stay[0]};
  static const double leaves = ${noon.stay[1]};
  static const curve = Cubic(${noon.curve.join(', ')});
  static const double waveLength = ${noon.wave.length};

  static final symbol = ${dartPath(noonShape)}
    ..fillType = PathFillType.evenOdd;

  /// The yellow that rises in it.
  static final wave = ${dartPath(wave())};
}

/// Lines of 1.5 on a square of 24.
abstract final class LookIcons {
${each(icons(), (name, icon) => `  static final ${name} = ${dartPath(icon)};\n`).join('\n')}}
`;
}

/** Behind the app from the first moment on, before Flutter draws anything. */
const android = (time: 'day' | 'night') => `<?xml version="1.0" encoding="utf-8"?>
<!-- Written by \`pnpm generate\` from packages/brand. Do not edit. -->
<resources>
    <color name="ground">${colours.ground[time]}</color>
</resources>
`;

/** Every generated file: its place in the project, and what is in it. */
export function files(): Map<string, Buffer> {
  const icon = readFileSync(`${ICONS}CREDIT.ar.txt`);
  return new Map<string, Buffer>([
    ['packages/web/src/look/look.generated.css', Buffer.from(css())],
    ['packages/web/src/look/shapes.generated.ts', Buffer.from(typeScript())],
    ['packages/mobile/lib/src/generated/look.dart', Buffer.from(dart())],
    [`packages/mobile/fonts/${typeface.mobile}`, readFileSync(`${FONT}${typeface.mobile}`)],
    ['packages/mobile/licences/Alexandria.txt', readFileSync(`${FONT}OFL.txt`)],
    ['packages/mobile/licences/Solar.txt', icon],
    ...APPS.flatMap((app): [string, Buffer][] => {
      const res = `apps/${app}/android/app/src/main/res`;
      return [
        [`${res}/values/colors.xml`, Buffer.from(android('day'))],
        [`${res}/values-night/colors.xml`, Buffer.from(android('night'))],
      ];
    }),
  ]);
}
