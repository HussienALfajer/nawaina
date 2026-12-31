// The files that the applications take their look from. `pnpm generate` writes them, and the check
// compares them with what is committed.
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { CITY, farCity, nearCity } from './city.ts';
import {
  colours,
  corner,
  motion,
  noon,
  PULL_ORDERS_AT,
  pairs,
  places,
  roadStep,
  size,
  space,
  type,
  typeface,
} from './look.ts';
import { type Icon, icons, type Line, logo, type Shape, symbol, wave } from './shapes.ts';

const FONT = fileURLToPath(new URL('../font/', import.meta.url));
const ICONS = fileURLToPath(new URL('../icons/', import.meta.url));
const NOTE = 'Written by `pnpm generate --only look` from packages/brand. Do not edit.';
const APPS = ['captain', 'customer'];

const each = <Value>(values: Record<string, Value>, line: (name: string, value: Value) => string) =>
  Object.entries(values).map(([name, value]) => line(name, value));
const camel = (name: string) => name.replace(/-(.)/g, (_, letter: string) => letter.toUpperCase());
const kebab = (name: string) => name.replace(/[A-Z]/g, (letter) => `-${letter.toLowerCase()}`);

function css(): string {
  const colour = (time: 'day' | 'night', only: (day: string, night: string) => boolean) =>
    each(colours, (name, value) => {
      if (!only(value.day, value.night)) return '';
      return `--${kebab(name)}: ${value[time] === 'none' ? 'transparent' : value[time]};`;
    }).filter(Boolean);
  const day = colour('day', () => true);
  const night = colour('night', (day, night) => day !== night);
  const variables = [
    `--typeface: ${typeface.name}, system-ui, "Segoe UI", Tahoma, sans-serif;`,
    ...each(
      type,
      (name, { size, weight, line }) =>
        `--type-${kebab(name)}: ${weight} ${size / 16}rem/${line} var(--typeface);`,
    ),
    ...each(space, (name, value) => `--space-${name}: ${value}px;`),
    ...each(corner, (name, value) => `--corner-${kebab(name)}: ${value}px;`),
    ...each(size, (name, value) => `--size-${kebab(name)}: ${value}px;`),
    ...each(motion, (name, value) => `--motion-${kebab(name)}: ${value}ms;`),
    `--noon-curve: cubic-bezier(${noon.curve.join(', ')});`,
    `--noon-half: ${noon.half}px;`,
    `--road-step: ${roadStep}px;`,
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

/* The second name keeps a part of a screen as it is by day, such as a ticket. */
:root,
.always-day {
${lines(['color-scheme: light;', ...day], '  ')}}

@media (prefers-color-scheme: dark) {
  /* Whoever chose light has it at night too. */
  :root:not([data-look="light"]) {
${lines(['color-scheme: dark;', ...night], '    ')}  }
}

:root[data-look="dark"] {
${lines(['color-scheme: dark;', ...night], '  ')}}

@keyframes noon-fill {
  0%, 100% { transform: translateY(${noon.empty}px); }
  ${from}, ${to} { transform: translateY(${noon.full}px); }
}

@keyframes noon-wave {
  to { transform: translateX(${noon.wave.length}px); }
}
`;
}

const layers = (icon: Icon, write: (shape: Shape) => string) =>
  each(icon as Record<string, Shape>, (layer, shape) => `${layer}: ${write(shape)}`).join(', ');

function typeScript(): string {
  const { width, height, path } = symbol();
  const whole = logo('stacked');
  return `// ${NOTE}

/** The noon, with the rule "evenodd". */
export const symbol = {
  width: ${width},
  height: ${height},
  path: '${path}',
} as const;

/** The logo, with the same rule. */
export const logo = {
  width: ${whole.width},
  height: ${whole.height},
  path: '${whole.path}',
} as const;

/** The yellow that rises in the noon. */
export const wave = '${wave().path}';

/** On a square of 24: \`line\` 1.5 wide, \`solid\` in the same colour, \`chosen\` in yellow under both. */
export const icons = {
${each(icons(), (name, icon) => `  '${name}': { ${layers(icon, ({ path }) => `'${path}'`)} },\n`).join('')}} as const;

/** How much of its way the circle of the pull has to go to order. */
export const pullOrdersAt = ${PULL_ORDERS_AT};

/** What a place of each type wears. A type that is not here wears \`unknown\`. */
export const places = {
${each(places, (name, { icon, colour }) => `  ${name}: { icon: '${icon}', colour: '--${kebab(colour)}' },\n`).join('')}} as const;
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
  const name = logo('name');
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

/// The written name of the logo.
abstract final class LookName {
  static const size = Size(${name.width}, ${name.height});
  static final path = ${dartPath(name)}
    ..fillType = PathFillType.evenOdd;
}

/// The two rows of houses behind the sign-in. Each begins again where it ends.
abstract final class LookCity {
  static const size = Size(${CITY.width}, ${CITY.height});
  static final far = ${dartPath(farCity())};
  static final near = ${dartPath(nearCity())};
}

/// A drawing on a square of 24.
class LookShape {
  LookShape({this.line, this.solid, this.chosen});

  /// Lines of 1.5, in the colour of the text.
  final Path? line;

  /// Filled with that colour too.
  final Path? solid;

  /// Filled with yellow, under both, when the icon is the chosen one.
  final Path? chosen;
}

abstract final class LookIcons {
${each(icons(), (name, icon) => `  static final ${camel(name)} = LookShape(${layers(icon, dartPath)});\n`).join('\n')}}

/// How much of its way the circle of the pull has to go to order.
const double lookPullOrdersAt = ${PULL_ORDERS_AT};

/// From one dash of the road to the next.
const double lookRoadStep = ${roadStep};

/// What a place of each type wears. A type that is not here wears \`unknown\`.
final Map<String, (LookShape, Color)> lookPlaces = {
${each(places, (name, { icon, colour }) => `  '${name}': (LookIcons.${camel(icon)}, LookColours.day.${colour}),\n`).join('')}};
`;
}

/** Behind the app from the first moment on, before Flutter draws anything. */
const android = (time: 'day' | 'night') => `<?xml version="1.0" encoding="utf-8"?>
<!-- Written by \`pnpm generate\` from packages/brand. Do not edit. -->
<resources>
    <color name="ground">${colours.ground[time]}</color>
</resources>
`;

/** The same for an iPhone. Its launch screen names this colour. */
const iphone = () => {
  const colour = (time: 'day' | 'night') => {
    const [red, green, blue] = [1, 3, 5].map((at) => `0x${colours.ground[time].slice(at, at + 2)}`);
    return { 'color-space': 'srgb', components: { red, green, blue, alpha: '1.000' } };
  };
  const dark = [{ appearance: 'luminosity', value: 'dark' }];
  const content = {
    colors: [
      { idiom: 'universal', color: colour('day') },
      { idiom: 'universal', appearances: dark, color: colour('night') },
    ],
    info: { author: 'xcode', version: 1 },
  };
  return `${JSON.stringify(content, null, 2)}\n`;
};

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
    // What both apps share draws with it too, and is compiled without them.
    ...['packages/mobile/android', ...APPS.map((app) => `apps/${app}/android/app`)].flatMap(
      (module): [string, Buffer][] => [
        [`${module}/src/main/res/values/colors.xml`, Buffer.from(android('day'))],
        [`${module}/src/main/res/values-night/colors.xml`, Buffer.from(android('night'))],
      ],
    ),
    ...APPS.map((app): [string, Buffer] => [
      `apps/${app}/ios/Runner/Assets.xcassets/Ground.colorset/Contents.json`,
      Buffer.from(iphone()),
    ]),
  ]);
}
