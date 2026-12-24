import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

/**
 * Every form of the logo, made from six black drawings: `logo/svg/nawaina-<shape>-black.svg`.
 * The owner approved those shapes (D-017). Nothing here changes a shape; it colours, places and sizes.
 */
export const LOGO = fileURLToPath(new URL('../logo/', import.meta.url));

export const COLOURS = { black: '#1A1920', yellow: '#FFCF19', white: '#FFFFFF' } as const;
type Colour = keyof typeof COLOURS;

/** `head` is the width of the passenger's head: the least free space around the logo (docs/product/brand.md). */
export const SHAPES = {
  symbol: { head: 91.4, pixels: 2000 },
  horizontal: { head: 91.4, pixels: 2400 },
  stacked: { head: 112.6, pixels: 1600 },
  small: { head: 91.4, pixels: 1600 },
  name: { head: 216.8, pixels: 2000 },
  slogan: { head: 560, pixels: 2400 },
} as const;
export type Shape = keyof typeof SHAPES;
const shapes = Object.keys(SHAPES) as Shape[];

/** The pairs that can be read. Yellow on white is missing on purpose: it disappears. */
const PAIRS: [ink: Colour, ground: Colour][] = [
  ['black', 'yellow'],
  ['black', 'white'],
  ['yellow', 'black'],
  ['white', 'black'],
];

export interface Picture {
  svg: string;
  width: number;
  height: number;
  pixels: number;
}

export const master = (shape: Shape) => readFileSync(`${LOGO}svg/nawaina-${shape}-black.svg`, 'utf8');

function parts(shape: Shape, colour: Colour) {
  const [, width, height, drawing] =
    /viewBox="0 0 (\S+) (\S+)"[^>]*>\n([\s\S]*)<\/svg>/.exec(master(shape)) ?? [];
  if (!width || !height || !drawing) throw new Error(`nawaina-${shape}-black.svg has another structure.`);
  return {
    width: Number(width),
    height: Number(height),
    drawing: drawing.replace(COLOURS.black, COLOURS[colour]),
  };
}

const svg = (box: string, content: string, label: string) =>
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${box}" role="img" aria-label="${label}">\n${content}</svg>\n`;

const round = (value: number) => Number(value.toFixed(3));
const labelOf = (shape: Shape) => (shape === 'slogan' ? 'نوينا… ووصلنا' : 'نوينا');

function plain(shape: Shape, colour: Colour): Picture {
  const { width, height, drawing } = parts(shape, colour);
  const { pixels } = SHAPES[shape];
  return { svg: svg(`0 0 ${width} ${height}`, drawing, labelOf(shape)), width, height, pixels };
}

/** On its background, with the free space around it. */
function ready(shape: Shape, ink: Colour, ground: Colour): Picture {
  const { width, height, drawing } = parts(shape, ink);
  const { head, pixels } = SHAPES[shape];
  const [w, h] = [round(width + 2 * head), round(height + 2 * head)];
  const box = `${-head} ${-head} ${w} ${h}`;
  const background = `  <rect x="${-head}" y="${-head}" width="${w}" height="${h}" fill="${COLOURS[ground]}"/>\n`;
  return { svg: svg(box, background + drawing, labelOf(shape)), width: w, height: h, pixels };
}

/** One shape in the middle of a coloured area. */
function onArea(
  shape: Shape,
  ink: Colour,
  area: { ground: Colour; w: number; h: number; r?: number },
  wide: number,
) {
  const { width, height, drawing } = parts(shape, ink);
  const scale = wide / width;
  const place = `translate(${round((area.w - wide) / 2)} ${round((area.h - height * scale) / 2)}) scale(${round(scale)})`;
  const corners = area.r ? ` rx="${area.r}"` : '';
  const background = `  <rect width="${area.w}" height="${area.h}"${corners} fill="${COLOURS[area.ground]}"/>\n`;
  const content = `${background}  <g transform="${place}">\n${drawing}  </g>\n`;
  return { svg: svg(`0 0 ${area.w} ${area.h}`, content, labelOf(shape)), width: area.w, height: area.h };
}

/** Square, because WhatsApp and Facebook cut a circle out of it. */
const profile = (ink: Colour, ground: Colour): Picture => ({
  ...onArea('symbol', ink, { ground, w: 1024, h: 1024 }, 660),
  pixels: 1024,
});

/** For a coach, which carries the name of its own company larger than this. */
const sticker = (): Picture => ({
  ...onArea('small', 'black', { ground: 'yellow', w: 1200, h: 540, r: 90 }, 900),
  pixels: 2400,
});

/** The drawings, each as an SVG and as a PNG without a background. The key is the name of the file. */
export function drawings(): Map<string, Picture> {
  const colours = Object.keys(COLOURS) as Colour[];
  return new Map([
    ...shapes.flatMap((shape) =>
      colours.map((colour) => [`nawaina-${shape}-${colour}`, plain(shape, colour)] as const),
    ),
    ['nawaina-profile-yellow', profile('black', 'yellow')],
    ['nawaina-profile-black', profile('yellow', 'black')],
    ['nawaina-profile-umrah', profile('black', 'white')],
    ['nawaina-sticker', sticker()],
  ]);
}

/** Pictures ready to send: only PNG, with their background. */
export const readyPictures = (): Map<string, Picture> =>
  new Map(
    shapes.flatMap((shape) =>
      PAIRS.map(
        ([ink, ground]) => [`nawaina-${shape}-${ink}-on-${ground}`, ready(shape, ink, ground)] as const,
      ),
    ),
  );

export const pixelHeight = ({ width, height, pixels }: Picture) => Math.round((pixels * height) / width);
