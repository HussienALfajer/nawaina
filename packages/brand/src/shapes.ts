// Reads the drawings of the logo and the icons as lines that the web and Flutter can both draw.
import { readdirSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { master } from './logo.ts';
import { noon } from './look.ts';

/** One line of a drawing, in absolute places. The numbers are in the order of SVG. */
export type Line = { to: 'M' | 'L' | 'C' | 'Q' | 'A' | 'Z'; at: number[] };
export type Shape = { path: string; lines: Line[] };

const COUNT: Record<string, number> = { M: 2, L: 2, H: 1, V: 1, C: 6, S: 4, Q: 4, T: 2, A: 7, Z: 0 };
const round = (value: number) => Number(value.toFixed(4));

/** Understands every command of an SVG path, so that a new icon needs no new code here. */
export function linesOf(path: string): Line[] {
  const lines: Line[] = [];
  let [x, y, startX, startY] = [0, 0, 0, 0];
  /** The last control point, which S and T continue from. */
  let control: { of: 'C' | 'Q'; x: number; y: number } | undefined;
  const push = (to: Line['to'], ...at: number[]) => lines.push({ to, at: at.map(round) });

  for (const [, command = '', rest = ''] of path.matchAll(/([a-zA-Z])([^a-zA-Z]*)/g)) {
    const kind = command.toUpperCase();
    const count = COUNT[kind];
    if (count === undefined) throw new Error(`"${command}" is not a command of an SVG path`);
    const numbers = numbersOf(kind, rest);
    if (count === 0 ? numbers.length > 0 : numbers.length === 0 || numbers.length % count !== 0) {
      throw new Error(`"${command}${rest}" has ${numbers.length} numbers`);
    }
    for (let first = 0; first === 0 || first < numbers.length; first += count || 1) {
      const n = numbers.slice(first, first + count);
      const [fromX, fromY] = command === kind ? [0, 0] : [x, y];
      const place = (index: number) => [fromX + (n[index] ?? 0), fromY + (n[index + 1] ?? 0)] as const;
      const mirrored = (of: 'C' | 'Q') =>
        control?.of === of ? ([2 * x - control.x, 2 * y - control.y] as const) : ([x, y] as const);
      const before = control;
      control = undefined;
      switch (kind) {
        case 'M':
          [x, y] = place(0);
          // More places after the first one are lines.
          if (first === 0) [startX, startY] = [x, y];
          push(first === 0 ? 'M' : 'L', x, y);
          break;
        case 'L':
          [x, y] = place(0);
          push('L', x, y);
          break;
        case 'H':
          x = fromX + (n[0] ?? 0);
          push('L', x, y);
          break;
        case 'V':
          y = fromY + (n[0] ?? 0);
          push('L', x, y);
          break;
        case 'C': {
          const [one, two, end] = [place(0), place(2), place(4)];
          push('C', ...one, ...two, ...end);
          control = { of: 'C', x: two[0], y: two[1] };
          [x, y] = end;
          break;
        }
        case 'S': {
          control = before;
          const [one, two, end] = [mirrored('C'), place(0), place(2)];
          push('C', ...one, ...two, ...end);
          control = { of: 'C', x: two[0], y: two[1] };
          [x, y] = end;
          break;
        }
        case 'Q': {
          const [one, end] = [place(0), place(2)];
          push('Q', ...one, ...end);
          control = { of: 'Q', x: one[0], y: one[1] };
          [x, y] = end;
          break;
        }
        case 'T': {
          control = before;
          const [one, end] = [mirrored('Q'), place(0)];
          push('Q', ...one, ...end);
          control = { of: 'Q', x: one[0], y: one[1] };
          [x, y] = end;
          break;
        }
        case 'A':
          [x, y] = place(5);
          push('A', ...n.slice(0, 5), x, y);
          break;
        default:
          [x, y] = [startX, startY];
          push('Z');
      }
    }
  }
  return lines;
}

/** The two flags of an arc may be written without a space after them: `a1 1 0 01.5.5`. */
function numbersOf(kind: string, text: string): number[] {
  const number = String.raw`[-+]?(?:\d+\.?\d*|\.\d+)(?:e[-+]?\d+)?`;
  if (kind !== 'A') return (text.match(new RegExp(number, 'gi')) ?? []).map(Number);
  const gap = String.raw`[\s,]*`;
  const arc = [number, number, number, '[01]', '[01]', number, number].map((part) => `(${part})`).join(gap);
  return [...text.matchAll(new RegExp(arc, 'gi'))].flatMap(([, ...parts]) => parts.map(Number));
}

const attribute = (element: string, name: string) => new RegExp(`\\s${name}="([^"]*)"`).exec(element)?.[1];

function shapeOf(svg: string, file: string): Shape {
  const paths = [...svg.matchAll(/<(path|circle|ellipse|rect|line|polyline|polygon)\b[^>]*>/g)].map(
    ([element, tag]) => {
      if (tag === 'path') return attribute(element, 'd') ?? '';
      if (tag !== 'circle') throw new Error(`${file}: <${tag}> is not understood yet. Draw it as a path.`);
      const [x = 0, y = 0, r = 0] = ['cx', 'cy', 'r'].map((name) => Number(attribute(element, name)));
      return `M${x - r} ${y}A${r} ${r} 0 1 1 ${x + r} ${y}A${r} ${r} 0 1 1 ${x - r} ${y}Z`;
    },
  );
  const path = paths.join('');
  return { path, lines: linesOf(path) };
}

export const ICONS = fileURLToPath(new URL('../icons/', import.meta.url));

/** What an icon is drawn from. Most have only lines. */
export type Icon = {
  /** Lines of 1.5, in the colour of the text. */
  line?: Shape;
  /** Filled with that colour too: the passenger's head, or the whole of a mark. */
  solid?: Shape;
  /** Filled with yellow, under the lines, when the icon is the chosen one. */
  chosen?: Shape;
};

/** Every icon in `icons/`, by the name of its file, on a square of 24. */
export function icons(): Record<string, Icon> {
  const files = readdirSync(ICONS).filter((file) => file.endsWith('.svg'));
  return Object.fromEntries(
    files.sort().map((file) => {
      const svg = readFileSync(`${ICONS}${file}`, 'utf8');
      const layer = (name: string) => new RegExp(`<path class="${name}"[^>]*>`).exec(svg)?.[0];
      const [solid, chosen] = [layer('solid'), layer('chosen')];
      const lines = svg.replace(solid ?? '', '').replace(chosen ?? '', '');
      const drawn = /<(path|circle)\b/.test(lines);
      if (
        !svg.includes('viewBox="0 0 24 24"') ||
        /stroke-width="(?!1\.5")/.test(svg) ||
        (drawn && !/fill="none"/.test(lines)) ||
        !(drawn || solid)
      )
        throw new Error(`icons/${file} is not a line of 1.5 on a square of 24`);
      const shape = (part: string) => shapeOf(part, `icons/${file}`);
      const icon: Icon = {
        ...(drawn && { line: shape(lines) }),
        ...(solid && { solid: shape(solid) }),
        ...(chosen && { chosen: shape(chosen) }),
      };
      return [file.replace('.svg', ''), icon];
    }),
  );
}

/** The noon as the owner approved it (D-017), from the drawing of the logo. */
export function symbol(): Shape & { width: number; height: number } {
  const svg = master('symbol');
  const [, width, height] = /viewBox="0 0 (\S+) (\S+)"/.exec(svg) ?? [];
  return { ...shapeOf(svg, 'the symbol'), width: Number(width), height: Number(height) };
}

/** The logo as a whole, or only its written name, for a place that colours it itself. */
export function logo(shape: 'stacked' | 'name'): Shape & { width: number; height: number } {
  const svg = master(shape);
  const [, width, height] = /viewBox="0 0 (\S+) (\S+)"/.exec(svg) ?? [];
  return { ...shapeOf(svg, `the logo "${shape}"`), width: Number(width), height: Number(height) };
}

/** The yellow that rises in the noon: waves above, and enough below them to fill it. */
export function wave(): Shape {
  const { length, height, crests } = noon.wave;
  const half = length / 2;
  const crest = `q${half / 2} ${-height} ${half} 0t${half} 0`;
  const bottom = Math.ceil(symbol().height - noon.full + height);
  const path = `M${-length} 0${crest.repeat(crests)}V${bottom}H${-length}Z`;
  return { path, lines: linesOf(path) };
}
