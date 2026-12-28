// S-015: writes azaz-drive.generated.json, the drive that the tests of the navigation follow. The streets and the turns are
// what the routing server answers for the small extract of the project; the car on them is invented: it brakes before
// a turn, and its phone finds itself some metres beside the truth. Nobody has driven it (U-09).
// node packages/mobile/acceptance/azaz-drive.mjs http://127.0.0.1:<port of a routing server>
import { writeFileSync } from 'node:fs';

const server = process.argv[2];
/** From the town hall to the village of Sijraz. */
const [FROM, TO] = [
  [37.043491, 36.585287],
  [37.014262, 36.575373],
];
const WIDE = 111_195 * Math.cos((36.59 * Math.PI) / 180);
const HIGH = 111_195;

const apart = (a, b) => Math.hypot((a[0] - b[0]) * WIDE, (a[1] - b[1]) * HIGH);
const round = (point) => point.map((number) => Number(number.toFixed(6)));
async function wayFrom(from, to) {
  const query = 'overview=full&geometries=geojson&steps=true';
  const answer = await fetch(`${server}/route/v1/driving/${from.join()};${to.join()}?${query}`);
  const [route] = (await answer.json()).routes;
  return {
    metres: Math.round(route.distance),
    seconds: Math.round(route.duration),
    line: route.geometry.coordinates.map(round),
    turns: route.legs[0].steps.map(({ distance, duration, name, maneuver }) => ({
      at: round(maneuver.location),
      type: maneuver.type,
      modifier: maneuver.modifier ?? null,
      exit: maneuver.exit ?? null,
      street: name || null,
      metres: Math.round(distance),
      seconds: Math.round(duration),
    })),
  };
}

/** The place after so many metres of the way, and the direction there. */
function placeAt(line, metres) {
  let left = metres;
  for (let index = 1; index < line.length; index += 1) {
    const [a, b] = [line[index - 1], line[index]];
    const long = apart(a, b);
    if (left <= long || index === line.length - 1) {
      const part = long === 0 ? 0 : Math.min(1, left / long);
      const [east, north] = [((b[0] - a[0]) * WIDE) / (long || 1), ((b[1] - a[1]) * HIGH) / (long || 1)];
      return { at: [a[0] + (b[0] - a[0]) * part, a[1] + (b[1] - a[1]) * part], east, north };
    }
    left -= long;
  }
}
const moved = ([x, y], east, north) => [x + east / WIDE, y + north / HIGH];
const lengthOf = (line) => line.slice(1).reduce((sum, point, index) => sum + apart(line[index], point), 0);
/** How far a point is from the nearest piece of the way. */
const beside = (line, point) =>
  Math.min(
    ...line.slice(1).map((b, index) => {
      const a = line[index];
      const [dx, dy] = [(b[0] - a[0]) * WIDE, (b[1] - a[1]) * HIGH];
      const [px, py] = [(point[0] - a[0]) * WIDE, (point[1] - a[1]) * HIGH];
      const part = Math.max(0, Math.min(1, (px * dx + py * dy) / (dx * dx + dy * dy || 1)));
      return Math.hypot(px - dx * part, py - dy * part);
    }),
  );

const way = await wayFrom(FROM, TO);
const whole = lengthOf(way.line);
let passed = 0;
const turnsAt = way.turns.map(({ metres }) => {
  const at = passed;
  passed += metres;
  return (at / way.metres) * whole;
});

// The same numbers every time.
let seed = 15;
const chance = () => {
  seed = (seed * 48_271) % 2_147_483_647;
  return seed / 2_147_483_647;
};
const drive = [];
let [metres, speed] = [0, 0];
while (metres < whole) {
  const next = turnsAt.find((at) => at > metres) ?? whole;
  const wanted = next - metres < 45 ? 5 : 12;
  speed = Math.max(3, Math.min(wanted, speed + 2.5, speed > wanted ? Math.max(wanted, speed - 3.5) : wanted));
  metres = Math.min(whole, metres + speed);
  const { at, east, north } = placeAt(way.line, metres);
  const [along, across] = [(chance() - 0.5) * 7, (chance() - 0.5) * 12];
  drive.push({
    at: round(moved(at, east * along - north * across, north * along + east * across)),
    accuracy: Math.round(5 + chance() * 8),
    metres: Math.round(metres * 10) / 10,
  });
}

/** 60 m beside the way, on neither side near another piece of it, and the way from there. */
const asides = [];
for (let at = 300; at < whole - 500; at += 10) {
  const { at: here, east, north } = placeAt(way.line, at);
  for (const side of [60, -60]) {
    const spot = round(moved(here, -north * side, east * side));
    if (Math.abs(beside(way.line, spot) - 60) < 1) asides.push({ metres: at, at: spot });
  }
}
const aside = asides[Math.floor(asides.length / 3)];
aside.way = await wayFrom(aside.at, TO);

const lines = (all) => `[\n${all.map((one) => `    ${JSON.stringify(one)}`).join(',\n')}\n  ]`;
const written = ({ metres, seconds, line, turns }) =>
  `{ "metres": ${metres}, "seconds": ${seconds},\n  "line": ${JSON.stringify(line)},\n  "turns": ${lines(turns)} }`;
writeFileSync(
  new URL('azaz-drive.generated.json', import.meta.url),
  `{ "about": "Written by azaz-drive.mjs. © OpenStreetMap contributors (ODbL)",\n"way": ${written(way)},\n"drive": ${lines(drive)},\n"aside": { "metres": ${aside.metres}, "at": ${JSON.stringify(aside.at)}, "way": ${written(aside.way)} } }\n`,
);
console.log(
  `${way.metres} m (${Math.round(whole)} by the line), ${way.turns.length} turns, ${drive.length} seconds, aside at ${aside.metres} of ${asides.length}`,
);
for (const [i, turn] of way.turns.entries()) {
  console.log(Math.round(turnsAt[i]), turn.type, turn.modifier, turn.exit, turn.street);
}
