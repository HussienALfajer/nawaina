// What `pnpm check` looks for in the look: pairs that cannot be read, and values written by hand.
import { colours, pairs } from './look.ts';

const channel = (value: number) => (value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4);

/** The lightness of a colour as WCAG 2 measures it. */
function luminance(hex: string): number {
  const [r = 0, g = 0, b = 0] = [1, 3, 5].map((at) =>
    channel(Number.parseInt(hex.slice(at, at + 2), 16) / 255),
  );
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

export function contrast(one: string, other: string): number {
  const [a, b] = [luminance(one), luminance(other)];
  return (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
}

/** Text reaches 4.5, a mark with a meaning 3 (docs/product/brand.md). */
export function unreadablePairs(): string[] {
  const problems: string[] = [];
  for (const [ground, { text = [], marks = [] }] of Object.entries(pairs)) {
    for (const [names, least, what] of [
      [text, 4.5, 'text'],
      [marks, 3, 'a mark'],
    ] as const) {
      for (const name of names) {
        for (const time of ['day', 'night'] as const) {
          const found = contrast(colours[name][time], colours[ground as keyof typeof colours][time]);
          if (!(found >= least))
            problems.push(
              `${name} on ${ground} by ${time} reaches ${found.toFixed(1)}; ${what} needs ${least}`,
            );
        }
      }
    }
  }
  return problems;
}

/** The names CSS gives to colours. `transparent` and `currentcolor` are none. */
const NAMED =
  'aliceblue|antiquewhite|aqua|aquamarine|azure|beige|bisque|black|blanchedalmond|blue|blueviolet|brown|burlywood|cadetblue|chartreuse|chocolate|coral|cornflowerblue|cornsilk|crimson|cyan|darkblue|darkcyan|darkgoldenrod|darkgr[ae]y|darkgreen|darkkhaki|darkmagenta|darkolivegreen|darkorange|darkorchid|darkred|darksalmon|darkseagreen|darkslateblue|darkslategr[ae]y|darkturquoise|darkviolet|deeppink|deepskyblue|dimgr[ae]y|dodgerblue|firebrick|floralwhite|forestgreen|fuchsia|gainsboro|ghostwhite|gold|goldenrod|gr[ae]y|green|greenyellow|honeydew|hotpink|indianred|indigo|ivory|khaki|lavender|lavenderblush|lawngreen|lemonchiffon|lightblue|lightcoral|lightcyan|lightgoldenrodyellow|lightgr[ae]y|lightgreen|lightpink|lightsalmon|lightseagreen|lightskyblue|lightslategr[ae]y|lightsteelblue|lightyellow|lime|limegreen|linen|magenta|maroon|mediumaquamarine|mediumblue|mediumorchid|mediumpurple|mediumseagreen|mediumslateblue|mediumspringgreen|mediumturquoise|mediumvioletred|midnightblue|mintcream|mistyrose|moccasin|navajowhite|navy|oldlace|olive|olivedrab|orange|orangered|orchid|palegoldenrod|palegreen|paleturquoise|palevioletred|papayawhip|peachpuff|peru|pink|plum|powderblue|purple|rebeccapurple|red|rosybrown|royalblue|saddlebrown|salmon|sandybrown|seagreen|seashell|sienna|silver|skyblue|slateblue|slategr[ae]y|snow|springgreen|steelblue|tan|teal|thistle|tomato|turquoise|violet|wheat|white|whitesmoke|yellow|yellowgreen';
const HEX = String.raw`#(?:[0-9a-f]{3,4}|[0-9a-f]{6}|[0-9a-f]{8})(?![\w-])`;
const FUNCTION = String.raw`(?<![\w-])(?:rgba?|hsla?|hwb|lab|lch|oklab|oklch|color|color-mix)\(`;
const PAINTED =
  'color|background|border|outline|fill|stroke|shadow|decoration|caret|accent|column-rule|gradient';

/** How a value looks that somebody wrote instead of taking it from the source. */
const CSS = [
  new RegExp(HEX, 'gi'),
  new RegExp(FUNCTION, 'gi'),
  // `red`, but not in `var(--red)` or in the name of a class.
  new RegExp(String.raw`(?:${PAINTED})[\w-]*\s*:[^;{}"]*?(?<![\w-])(?:${NAMED})(?![\w-])`, 'gi'),
  /(?<![\w-])font-size\s*:\s*(?!(?:inherit|var\(|100%)[^;]*(?:[;}"]|$))/gi,
  /(?<![\w-])font\s*:[^;{}]*\d/gi,
  /(?<![\w-])border(?:-[\w-]+)?-radius\s*:(?=[^;{}]*[1-9])/gi,
];
const SCRIPT = [
  new RegExp(String.raw`(?<=['"\`][^'"\`\n]*)${HEX}`, 'gi'),
  new RegExp(String.raw`(?<=['"\`][^'"\`\n]*)${FUNCTION}`, 'gi'),
  new RegExp(
    String.raw`(?:${PAINTED})\w*\s*(?:=|:)\s*\{?\s*(['"\`])(?:[^'"\`\n]*[\s,(])?(?:${NAMED})(?=[\s,)'"\`])`,
    'gi',
  ),
  // Behind a condition: `color: open ? 'red' : 'blue'`.
  new RegExp(String.raw`(?:${PAINTED})\w*\s*(?:=|:)[^,;\n]*?['"\`](?:${NAMED})['"\`]`, 'gi'),
  /\bfontSize\s*(?:=|:)(?:[^,;\n]*[?:])?\s*\{?\s*['"`]?\.?\d/g,
  /(?<![\w-])font\s*(?:=|:)\s*\{?\s*['"`][^'"`\n]*\d/g,
  // CSS inside a text.
  /(?<![\w-])(?:font-size|border(?:-[\w-]+)?-radius)\s*:\s*\.?[1-9]/g,
  /\bborder\w*Radius\s*(?:=|:)\s*\{?\s*['"`]?(?!0\b(?!\.))\.?\d/g,
];
const DART = [
  /\b(?:Color\s*\(|Color\.from\w*\(|HSLColor\.|HSVColor\.|CupertinoColors\.)/g,
  /\bColors\.(?!transparent\b)/g,
  /\bfontSize\s*:(?:[^,;\n]*[?:])?\s*\.?\d/g,
  /\b(?:Border)?Radius(?:Directional)?\.(?:circular|elliptical)\(\s*(?!0[,)])\.?\d/g,
];
const ANDROID = [
  new RegExp(HEX, 'gi'),
  /@android:color\/(?!transparent\b)/g,
  /textSize"?\s*[>=]\s*"?\d/g,
  /[rR]adius\s*=\s*"(?!0(?:dp)?")/g,
];

const RULES: [RegExp, RegExp[]][] = [
  [/\.css$/, CSS],
  [/\.html$/, CSS],
  [/\.tsx?$/, SCRIPT],
  [/\.dart$/, DART],
  [/\.xml$/, ANDROID],
  [/\.(?:kt|java)$/, [/\b0x[0-9a-f]{8}\b/gi, /"#[0-9a-f]{6,8}"/gi, /\bColor\.(?:rgb|argb|[A-Z]{3,}\b)/g]],
];

/** Comments become empty, and every line keeps its number. */
const withoutComments = (text: string) =>
  text.replace(/<!--[\s\S]*?-->|\/\*[\s\S]*?\*\/|(?<=^|[\s;{}(),])\/\/[^\n]*/g, (comment) =>
    comment.replace(/[^\n]/g, ' '),
  );

/** The lines of a file that hold a colour, a font size or a corner of their own. */
export function writtenByHand(file: string, text: string): string[] {
  const rules = RULES.find(([name]) => name.test(file))?.[1] ?? [];
  const code = withoutComments(text);
  const lines = new Set(
    rules.flatMap((rule) =>
      [...code.matchAll(rule)].map(
        ({ index, 0: found }) =>
          // Where the match ends, because a declaration can begin on the line before its value.
          code.slice(0, index + found.length).split('\n').length,
      ),
    ),
  );
  const all = text.split('\n');
  return [...lines].sort((a, b) => a - b).map((line) => `${file}:${line}: ${all[line - 1]?.trim()}`);
}
