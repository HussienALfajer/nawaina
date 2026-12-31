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
  /** The turn after the next one, below it in the same bar. */
  turnAfter: always('#34333D'),
  brandPale: always('#FFF1C0'),
  /** Text and arrows on `onBrand`, `danger`, `call` and the tiles of places. */
  onDark: always(COLOURS.white),
  /** The menu of the admin panel and what is said quietly on `onBrand`. */
  onDarkSoft: always('#E4E5EA'),
  /** The streets behind the sign-in of the staff, on `onBrand`. They carry no meaning. */
  street: always('#4A4957'),
  mainStreet: always('#5E5C6C'),
  /** The two rows of houses behind the sign-in: on yellow for customers, on black for captains. */
  cityFar: always('#F2BE00'),
  cityNear: always('#DDA900'),
  cityFarAtNight: always('#2C2B35'),
  cityNearAtNight: always('#3D3B48'),
  roadAtNight: always('#0E0D12'),
  ground: { day: '#F2F4F5', night: '#16151B' },
  card: { day: '#FFFFFF', night: '#24232C' },
  sheet: { day: '#FFFFFF', night: '#302F3B' },
  ink: { day: '#1A1920', night: '#F4F4F6' },
  soft: { day: '#5E5E66', night: '#B4B4BE' },
  /** The chosen line of a list or of a wheel. */
  chosenRow: { day: '#FFF1C0', night: '#3D3A2B' },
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
  /** The second frame of the chosen seat, which a dark screen needs. */
  seatChosenEdge: { day: NONE, night: '#FFFFFF' },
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
  /** Our own map (ADR-0004), whose names and points are written in `ink`. */
  mapGround: { day: '#E9ECEE', night: '#16151B' },
  mapGreen: { day: '#DDEFE2', night: '#1B2A25' },
  mapWater: { day: '#CBE0F4', night: '#1B2C4A' },
  mapRoad: { day: '#FFFFFF', night: '#45444F' },
  mapMainRoad: { day: '#FFF1C0', night: '#5A5966' },
  /** The way of a ride, and the part of it that the car has driven. */
  route: { day: '#1A63D8', night: COLOURS.yellow },
  routeDriven: { day: '#6B7180', night: '#A9A8B5' },
  /** The border of the city or of the service, and what lies inside it. */
  zoneEdge: { day: COLOURS.black, night: COLOURS.yellow },
  zone: always(`${COLOURS.yellow}47`),
} as const satisfies Record<string, Colour>;
export type ColourName = keyof typeof colours;

/**
 * What may be drawn on which area. Text reaches 4.5; a mark that carries a meaning, such as an icon,
 * a frame or the noon, reaches 3. The tests of the pieces refuse every other pair.
 */
export const pairs: Partial<Record<ColourName, { text?: ColourName[]; marks?: ColourName[] }>> = {
  ground: { text: ['ink', 'soft', 'link', 'bad'], marks: ['ink', 'soft', 'edge', 'link', 'bad'] },
  card: {
    // Green is the code that was right.
    text: ['ink', 'soft', 'link', 'bad', 'good'],
    marks: ['ink', 'soft', 'edge', 'link', 'bad', 'good'],
  },
  sheet: {
    text: ['ink', 'soft', 'link', 'bad'],
    marks: ['ink', 'soft', 'edge', 'link', 'bad', 'good'],
  },
  chosenRow: { text: ['ink'], marks: ['ink'] },
  bone: { text: ['ink', 'soft'], marks: ['ink'] },
  mapGround: { text: ['ink'], marks: ['zoneEdge', 'route', 'routeDriven'] },
  brand: { text: ['onBrand', 'onBrandSoft'], marks: ['onBrand'] },
  brandPale: { text: ['onBrand'], marks: ['onBrand'] },
  pulled: { text: ['onBrand'], marks: ['onBrand'] },
  // The tick of a chosen card, the arrow of a pull that cannot be moved.
  ink: { marks: ['card', 'sheet'] },
  soft: { marks: ['card'] },
  // The circle of a button, the stub of a ticket, the button on yellow.
  onBrand: { text: ['onDark', 'onDarkSoft', 'brand'], marks: ['onDark', 'brand'] },
  turnAfter: { text: ['onDark'], marks: ['brand'] },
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
  /** «أهلًا يا خالد» while somebody enters an app. */
  greeting: { size: 36, weight: 700, line: 1.4 },
  /** The title of a page of the admin panel, and of the paper under the city. */
  pageTitle: { size: 27, weight: 700, line: 1.4 },
  /** The name of the panel beside its sign-in. */
  panelTitle: { size: 44, weight: 700, line: 1.3 },
  cardTitle: { size: 24, weight: 700, line: 1.4 },
  /** An important line and the text of a button. */
  strong: { size: 18, weight: 700, line: 1.4 },
  text: { size: 17, weight: 400, line: 1.5 },
  label: { size: 16, weight: 500, line: 1.5 },
  /** The smallest on a phone. */
  small: { size: 16, weight: 400, line: 1.5 },
  office: { size: 15, weight: 400, line: 1.5 },
  /** On the ticket of a ride: who comes, and the plate, which is large when the car stands there. */
  captain: { size: 22, weight: 700, line: 1.4 },
  plate: { size: 17, weight: 700, line: 1.4 },
  largePlate: { size: 30, weight: 700, line: 1.4 },
  /** What a captain reads while driving: nothing there is smaller (AC-4 of S-014). */
  driving: { size: 18, weight: 400, line: 1.5 },
  /** The price of an order, the minutes of a way, and the cash. The second one of each is for a short phone. */
  orderPrice: { size: 60, weight: 700, line: 1.1 },
  orderPriceLow: { size: 46, weight: 700, line: 1.1 },
  wayMinutes: { size: 40, weight: 700, line: 1.2 },
  wayMinutesLow: { size: 31, weight: 700, line: 1.2 },
  cash: { size: 96, weight: 700, line: 1.1 },
  /** The bar with the next turn, read at arm's length while driving. */
  turnMetres: { size: 33, weight: 700, line: 1.2 },
  turnMetresLow: { size: 26, weight: 700, line: 1.2 },
  turnWords: { size: 19, weight: 700, line: 1.35 },
  turnWordsLow: { size: 18, weight: 700, line: 1.35 },
  /** Who made the map. Nobody has to read it to use the app, but it has to stand there. */
  credit: { size: 11, weight: 400, line: 1.5 },
} as const satisfies Record<string, Type>;

/** In logical pixels, from the smallest to the largest. `edge` is the one of a screen. */
export const space = { hair: 4, tight: 8, close: 12, near: 16, edge: 24, apart: 32, far: 48 } as const;

export const corner = {
  card: 26,
  /** The bar with the next turn, over the map. */
  turn: 24,
  sheet: 28,
  choice: 20,
  field: 18,
  tile: 12,
  /** A box for one digit of a code. */
  digit: 14,
  /** A seat from above: round at the head, less so at the back, where it has a bar. */
  seatHead: 15,
  seatBack: 9,
  seatBar: 4,
  /** The shape of a word that is not there yet. */
  bone: 7,
  /** From and to on one card, the frame of a number plate, and the mark where a way ends. */
  journey: 22,
  plate: 8,
  goal: 3.5,
  full: 999,
} as const;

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
  pull: 68,
  pullCircle: 56,
  /** From the circle of the pull to its edge. */
  pullInset: 6,
  field: 58,
  choice: 80,
  row: 68,
  tick: 25,
  /** The square behind the icon of a place, and the icon on it. */
  tile: 46,
  iconInTile: 28,
  iconInTab: 28,
  /** The icon of what is missing. */
  iconOfNothing: 40,
  noonLarge: 104,
  noonWaiting: 74,
  /** The button of the camera with which a captain photographs papers. */
  shutter: 82,
  /** A round button on the page of a call, its icon, and the first letter of the other one. */
  callButton: 72,
  iconInCall: 32,
  callFace: 120,
  /** The outline of the large noon, drawn inside its shape. */
  noonOutline: 5,
  /** A row that does not fit makes every seat of the plan narrower, never under `seatLeast`. */
  seat: 72,
  seatHeight: 52,
  seatLeast: 44,
  officeRow: 44,
  /** The admin panel: its menu, a line in it, the first letter of a person. */
  rail: 224,
  railRow: 38,
  avatar: 40,
  avatarInRow: 34,
} as const;

/** In milliseconds. */
export const motion = {
  press: 120,
  /** After a press, with a small spring. */
  pressEnds: 420,
  /** The circle that spreads from the finger. */
  pressSpreads: 620,
  noonFill: 2600,
  noonWave: 1300,
  road: 700,
  pullBack: 280,
  /** A press shows the way for this long before the circle returns. */
  pullHint: 260,
  /** On the web in both directions, in the apps only as it leaves. */
  sheet: 320,
  sheetComes: 480,
  /** The next page of an app: the old one leaves, and the new one starts a little later. */
  pageLeaves: 300,
  pageComes: 480,
  pageWaits: 60,
  /** What ends falls away, and the page under it steps forward. */
  endFalls: 440,
  endReveals: 520,
  iconFill: 450,
  /** A wrong code shakes once. */
  wrong: 380,
  /** A right one turns green box by box. */
  rightApart: 45,
  rightFill: 250,
  /** A digit lands in its place, and those of a complete number wave one after another. */
  digitFalls: 460,
  digitWave: 500,
  digitWaveApart: 34,
  /** A digit in its box, a tick. */
  digitComes: 340,
  /** A notice or a line that changes with what is typed. */
  lineComes: 420,
  /** What somebody writes lands in the conversation. */
  bubble: 420,
  /** The chosen stars turn into their place one after another, and the words below them follow. */
  starTurns: 460,
  starsApart: 55,
  tagsApart: 50,
  /** The question how it was, when the receipt has told what it has to tell: to a captain and to a customer. */
  rateComes: 1900,
  rateComesLate: 2300,
  rateBoxComes: 500,
  /** The contents of a new page, one after another. */
  contents: 440,
  contentsApart: 32,
  /** The city behind the sign-in: one round of each row of houses, and one dash of the road. */
  cityFar: 60_000,
  cityNear: 26_000,
  cityRoad: 900,
  cityShrinks: 350,
  /** Entering an app (D-051): the city grows over the page, greets, and leaves to the right. */
  entrance: 2300,
  entranceGrows: 720,
  entrancePaper: 460,
  entranceGreets: 520,
  entranceContents: 1760,
  /** The title of a page of the admin panel, when the page changes. */
  title: 420,
  /** Day and night, as a circle from the button. */
  dayAndNight: 620,
  /** Entering the panel: the form leaves, the black area grows, and then the panel is there. */
  formLeaves: 300,
  panelGrows: 640,
  panelEntered: 760,
  /** The view of a map goes to what matters now. */
  glide: 750,
  /** The digits of a changed number turn like a meter, the last one first. */
  digits: 750,
  digitsApart: 60,
  /** Light that passes over what is loading. */
  loadingLight: 1400,
  /** The other ways from one page of an app to the next: a circle from the finger, up from below, a fade. */
  pageCircle: 640,
  pageRises: 560,
  pageFades: 320,
  /** What stands on both pages travels from its old place to its new one. */
  travels: 520,
  /** The ticket lands, and its stub is torn off when the ride starts. */
  ticketLands: 850,
  stubTears: 950,
  /** The end of a ride: the road brakes, two words come, and the receipt is printed. */
  roadBrakes: 1350,
  wordComes: 500,
  receiptPrints: 1150,
  /** The chosen car drives out and comes in again. */
  carDrives: 980,
  /** The car of a new captain comes onto the page that greets them, after the page itself. */
  carArrives: 1350,
  /** The drop that runs through the bar of the customer, and the bar itself when it goes. */
  tabMark: 720,
  tabIcon: 820,
  tabBarGoes: 500,
  /** A route draws itself on the map after the page has come. */
  routeWaits: 520,
  routeDraws: 850,
  /** The sign of the next turn. Its words and metres change at once. */
  turnComes: 300,
  /** The arrow of a new way, while it is looked for. */
  spins: 1000,
  /** A phone finds itself once a second. The street moves on evenly until the next time. */
  street: 1000,
  /** Something small springs up: a pin, a plate, a car on the map. */
  pops: 500,
  /** Another captain was first: it is read, and then the waiting goes on by itself. */
  readsLate: 5000,
  /** The circles around somebody for whom a captain is looked for. */
  pulse: 2400,
  /** The rings around the sign of an alarm that nobody follows yet. */
  alarmRings: 1800,
  /** A call grows over the page, and its green button shakes until somebody answers. */
  callComes: 500,
  callShakes: 1400,
} as const;

/** From one dash of the road to the next, under a waiting noon and under the city. */
export const roadStep = 24;

/** How far the circle of the pull has to go before letting go orders, as a share of its way. */
export const PULL_ORDERS_AT = 0.72;

/**
 * What a place wears, by the type that the server sends: one table for the whole country (D-022).
 * A type that is not here, from a newer server, wears `unknown`.
 */
export const places = {
  bus_station: { icon: 'coach', colour: 'placeTravel' },
  airport: { icon: 'airport', colour: 'placeTravel' },
  landmark: { icon: 'landmark', colour: 'placeLandmark' },
  public_office: { icon: 'public-office', colour: 'placeLandmark' },
  university: { icon: 'university', colour: 'placeEducation' },
  school: { icon: 'school', colour: 'placeEducation' },
  hospital: { icon: 'hospital', colour: 'placeHealth' },
  pharmacy: { icon: 'pharmacy', colour: 'placeHealth' },
  mosque: { icon: 'mosque', colour: 'placeWorship' },
  church: { icon: 'church', colour: 'placeWorship' },
  park: { icon: 'park', colour: 'placeWorship' },
  market: { icon: 'market', colour: 'placeMarket' },
  restaurant: { icon: 'restaurant', colour: 'placeMarket' },
  hotel: { icon: 'hotel', colour: 'placeMarket' },
  street: { icon: 'street', colour: 'placeOther' },
  unknown: { icon: 'place', colour: 'placeOther' },
} as const satisfies Record<string, { icon: string; colour: ColourName }>;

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
