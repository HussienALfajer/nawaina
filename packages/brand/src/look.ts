import { COLOURS } from './logo.ts';

/**
 * The look of every application: the only place where a colour, a size or a duration is written.
 * `pnpm generate --only look` makes the files of the web and of Flutter from it. What each value is
 * for: docs/specs/M0.3-design-system.md. A name says what a value is for, not how it looks.
 */

type Colour = { day: string; night: string };
const always = (value: string): Colour => ({ day: value, night: value });
/** Drawn by day, by night or at both times. `NONE` is a colour that lets everything through. */
const NONE = 'none';

export const colours = {
  brand: always(COLOURS.yellow),
  onBrand: always(COLOURS.black),
  onBrandSoft: always('#4A4326'),
  brandPale: always('#FFF1C0'),
  /** Text and arrows on `onBrand`, `danger`, `call` and the tiles of places. */
  onDark: always(COLOURS.white),
  ground: { day: '#F2F4F5', night: '#16151B' },
  card: { day: '#FFFFFF', night: '#24232C' },
  sheet: { day: '#FFFFFF', night: '#302F3B' },
  ink: { day: '#1A1920', night: '#F4F4F6' },
  soft: { day: '#5E5E66', night: '#B4B4BE' },
  /** Between rows. It carries no meaning, so it may be faint. */
  line: { day: '#DFE1E5', night: '#3A3946' },
  edge: { day: '#7D7D87', night: '#8E8D99' },
  bone: { day: '#E3E5E9', night: '#373643' },
  link: { day: '#1A63D8', night: '#8DB6FF' },
  good: { day: '#046B55', night: '#5FD6B5' },
  goodGround: { day: '#DDF3EC', night: '#12352C' },
  warn: { day: '#8F3F00', night: '#FFB875' },
  warnGround: { day: '#FFE6CD', night: '#4B2B10' },
  bad: { day: '#B3261F', night: '#FF9A93' },
  badGround: { day: '#FBE4E2', night: '#47201E' },
  infoGround: { day: '#E3ECFB', night: '#1B2C4A' },
  offline: { day: '#1A1920', night: '#F4F4F6' },
  onOffline: { day: '#FFFFFF', night: '#1A1920' },
  danger: always('#C8322B'),
  call: always('#05856A'),
  pulled: always('#E9B800'),
  noonRest: always('#8E8D99'),
  disc: { day: '#1A1920', night: '#0B0B0F' },
  discEdge: { day: NONE, night: '#8E8D99' },
  paper: always('#FFFFFF'),
  onPaper: always('#1A1920'),
  /** The last two digits say how much of what is behind stays visible. */
  veil: { day: '#14131A6B', night: '#000000AD' },
  seatTaken: { day: '#1A1920', night: '#0B0B0F' },
  seatTakenBar: { day: '#4B4A57', night: '#5A5966' },
  seatHeld: { day: '#C9CBD1', night: '#5A5966' },
  onSeatHeld: { day: '#3F3E49', night: '#F0F0F4' },
  seatHeldBar: { day: '#A5A7B0', night: '#85848F' },
  man: always('#9CC8FF'),
  woman: always('#FF9CC8'),
  placeTravel: always('#1A63D8'),
  placeLandmark: always('#7A55C7'),
  placeEducation: always('#D4551F'),
  placeHealth: always('#C8322B'),
  placeWorship: always('#05856A'),
  placeMarket: always('#A84A00'),
  placeOther: always('#5E5E66'),
} as const satisfies Record<string, Colour>;
export type ColourName = keyof typeof colours;

/**
 * What may be drawn on which area. Text reaches 4.5; a mark that carries a meaning, such as an icon,
 * a frame or the noon, reaches 3. The tests of the pieces refuse every other pair.
 */
export const pairs: Partial<Record<ColourName, { text?: ColourName[]; marks?: ColourName[] }>> = {
  ground: { text: ['ink', 'soft', 'link', 'bad'], marks: ['ink', 'soft', 'edge', 'link', 'bad'] },
  card: { text: ['ink', 'soft', 'link', 'bad'], marks: ['ink', 'soft', 'edge', 'link', 'bad'] },
  sheet: { text: ['ink', 'soft', 'link', 'bad'], marks: ['ink', 'soft', 'edge', 'link', 'bad'] },
  bone: { text: ['ink', 'soft'], marks: ['ink'] },
  brand: { text: ['onBrand', 'onBrandSoft'], marks: ['onBrand'] },
  brandPale: { text: ['onBrand'], marks: ['onBrand'] },
  pulled: { text: ['onBrand'], marks: ['onBrand'] },
  // The circle of a button, the stub of a ticket, the button on yellow.
  onBrand: { text: ['onDark', 'brand'], marks: ['onDark', 'brand'] },
  disc: { marks: ['noonRest', 'brand'] },
  infoGround: { text: ['ink'], marks: ['link'] },
  goodGround: { text: ['ink'], marks: ['good'] },
  warnGround: { text: ['ink'], marks: ['warn'] },
  badGround: { text: ['ink'], marks: ['bad'] },
  offline: { text: ['onOffline'], marks: ['onOffline'] },
  danger: { text: ['onDark'], marks: ['onDark'] },
  call: { text: ['onDark'], marks: ['onDark'] },
  paper: { text: ['onPaper'], marks: ['onPaper'] },
  seatTaken: { text: ['onDark'], marks: ['brand', 'man', 'woman'] },
  seatHeld: { text: ['onSeatHeld'], marks: ['onSeatHeld'] },
  placeTravel: { marks: ['onDark'] },
  placeLandmark: { marks: ['onDark'] },
  placeEducation: { marks: ['onDark'] },
  placeHealth: { marks: ['onDark'] },
  placeWorship: { marks: ['onDark'] },
  placeMarket: { marks: ['onDark'] },
  placeOther: { marks: ['onDark'] },
};

export const typeface = { name: 'Alexandria', web: 'Alexandria.woff2', mobile: 'Alexandria.ttf' };

type Type = { size: number; weight: 400 | 500 | 700; line: number };
/** Sizes grow with the text size of the phone or the browser. */
export const type = {
  price: { size: 56, weight: 700, line: 1.2 },
  screenTitle: { size: 32, weight: 700, line: 1.4 },
  cardTitle: { size: 24, weight: 700, line: 1.4 },
  /** An important line and the text of a button. */
  strong: { size: 18, weight: 700, line: 1.4 },
  text: { size: 17, weight: 400, line: 1.5 },
  label: { size: 16, weight: 500, line: 1.5 },
  /** The smallest on a phone. */
  small: { size: 16, weight: 400, line: 1.5 },
  office: { size: 15, weight: 400, line: 1.5 },
} as const satisfies Record<string, Type>;

/** In logical pixels, from the smallest to the largest. `edge` is the one of a screen. */
export const space = { hair: 4, tight: 8, close: 12, near: 16, edge: 24, apart: 32, far: 48 } as const;

export const corner = { card: 26, sheet: 28, choice: 20, field: 18, tile: 12, full: 999 } as const;

/** Sizes that a piece has on the web and in the apps. */
export const size = {
  /** The least that a finger has to hit. */
  touch: 48,
  button: 60,
  circle: 42,
  /** From the circle to the end of the button. */
  circleInset: 9,
  noonInCircle: 27,
  icon: 24,
  focus: 3,
} as const;

/** In milliseconds. */
export const motion = {
  press: 120,
  noonFill: 2600,
  noonWave: 1300,
  road: 700,
  pullBack: 280,
  sheet: 320,
  iconFill: 450,
} as const;

/**
 * How the noon fills (D-023), in the units of its drawing, which is 422 wide and 311.98 high. The
 * yellow has a wave as its upper side: `crests` waves of `length`, pulled up and down by `height`, that pass while
 * it rises from `empty` to `full`, stays there from one share of the time to another, and sinks.
 */
export const noon = {
  empty: 326,
  full: -16,
  /** Where it stands still with "reduce motion": half of its area is yellow. Most of it lies low. */
  half: 215,
  stay: [0.46, 0.54],
  curve: [0.45, 0.05, 0.55, 0.95],
  wave: { length: 120, height: 14, crests: 5 },
} as const;
