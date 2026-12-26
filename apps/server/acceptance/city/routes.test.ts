// S-010, AC-2, AC-7 and AC-8 at the server: the map, and the way between two points.
import { get } from 'node:http';
import { type Place, placesOfAzaz } from '@nawaina/test-environment/city';
import { afterAll, beforeAll, expect, test } from 'vitest';
import { type Point, routeBetween } from '../../src/routes/routes.ts';
import { refusal, startWorld, type World } from './world.ts';

let world: World;
beforeAll(async () => {
  world = await startWorld();
});
afterAll(() => world?.close());

const at = (longitude: number, latitude: number): Point => ({ longitude, latitude });
/** Metres between two points, near enough in a city. */
const apart = (a: Point, b: Point) =>
  Math.hypot(
    (a.longitude - b.longitude) * 111_320 * Math.cos((a.latitude * Math.PI) / 180),
    (a.latitude - b.latitude) * 111_100,
  );
const lengthOf = (line: Point[]) =>
  line.slice(1).reduce((sum, point, index) => sum + apart(line[index] as Point, point), 0);

test('AC-2 the map package is ours, read in parts, and unchanged it is not sent again', async () => {
  const address = `${world.nawaina.apiUrl}/v1/map.pmtiles`;
  const part = await fetch(address, { headers: { Range: 'bytes=0-6' } });
  expect(part.status).toBe(206);
  expect(part.headers.get('Content-Range')).toMatch(/^bytes 0-6\/\d+$/);
  expect(await part.text()).toBe('PMTiles');
  // Not with `fetch`: that of Node adds "no-cache", which asks for the file whether it changed or not.
  const headers = { 'If-None-Match': part.headers.get('ETag') ?? '' };
  const again = await new Promise((done, fail) => {
    get(address, { headers }, (response) => done(response.resume().statusCode)).on('error', fail);
  });
  expect(again).toBe(304);
});

test('AC-7 20 pairs of points in Azaz have a line, metres, seconds and turns in under 300 ms each', async () => {
  const places = (await placesOfAzaz(world.nawaina)).slice(0, 40);
  const pairs = Array.from(
    { length: 20 },
    (_, index) => [places[index], places[39 - index]] as [Place, Place],
  );
  for (const [from, to] of pairs) {
    const what = `${from.name} → ${to.name}`;
    const started = performance.now();
    const route = await routeBetween(world.city, from, to);
    expect(performance.now() - started, what).toBeLessThan(300);
    for (const number of [route.metres, route.seconds]) {
      expect(Number.isSafeInteger(number), what).toBe(true);
      expect(number, what).toBeGreaterThan(0);
    }
    const [first, last] = [route.line[0] as Point, route.line.at(-1) as Point];
    expect(apart(first, from), what).toBeLessThanOrEqual(201);
    expect(apart(last, to), what).toBeLessThanOrEqual(201);
    expect(Math.abs(lengthOf(route.line) - route.metres), what).toBeLessThan(5 + route.metres / 100);
    expect(route.turns.length, what).toBeGreaterThanOrEqual(2);
    for (const turn of route.turns) {
      expect(route.line, what).toContainEqual(turn.at);
      expect(Number.isSafeInteger(turn.metres), what).toBe(true);
    }
  }
});

test('AC-7 a one-way street of the extract is followed one way and gone round the other way', async () => {
  // Way 155691281 of OpenStreetMap, `oneway=yes`, and two of its points.
  const [start, end] = [at(37.0421743, 36.5854085), at(37.0517722, 36.5847925)];
  const along = await routeBetween(world.city, start, end);
  const against = await routeBetween(world.city, end, start);
  expect(along.metres).toBeLessThan(900);
  expect(against.metres).toBeGreaterThan(along.metres * 1.5);
});

test('AC-8 a point without a road within 200 m has no route', async () => {
  const known = at(37.0447, 36.5862);
  // Far outside the extract, and in the fields south of the town, 331 m from the nearest road of it.
  for (const nowhere of [at(38.9, 34.1), at(37.034, 36.572)]) {
    for (const [from, to] of [
      [known, nowhere],
      [nowhere, known],
    ] as const) {
      expect((await refusal(routeBetween(world.city, from, to))).code).toBe('no_route');
    }
  }
});

test('AC-8 a routing server that is stuck or off gives no route, never a straight line', async () => {
  const [from, to] = [at(37.0447, 36.5862), at(37.0517, 36.5847)];
  await world.routing.freeze();
  try {
    const started = Date.now();
    expect((await refusal(routeBetween(world.city, from, to))).code).toBe('no_route');
    expect(Date.now() - started).toBeLessThan(5_000);
  } finally {
    await world.routing.thaw();
  }
  await world.routing.stop();
  expect((await refusal(routeBetween(world.city, from, to))).code).toBe('no_route');
  await world.routing.start();
  expect((await routeBetween(world.city, from, to)).metres).toBeGreaterThan(0);
});
