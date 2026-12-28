// A routing server for a computer that cannot run containers, such as GitHub's Mac with the virtual iPhone. It
// knows no streets: every way is a straight line, a bit longer than it is and at the speed of a town. It answers
// as OSRM does, so far as the server asks. Whatever depends on real ways is tested with the real one.
import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';

type Spot = [longitude: number, latitude: number];
const LONGER_THAN_STRAIGHT = 1.3;
const METRES_PER_SECOND = 7;
const PARTS = 10;

function way(from: Spot, to: Spot) {
  const east = (to[0] - from[0]) * 111_195 * Math.cos((from[1] * Math.PI) / 180);
  const distance = Math.hypot(east, (to[1] - from[1]) * 111_195) * LONGER_THAN_STRAIGHT;
  return { distance, duration: distance / METRES_PER_SECOND };
}

function route(from: Spot, to: Spot) {
  const { distance, duration } = way(from, to);
  const point = (part: number): Spot => [
    from[0] + ((to[0] - from[0]) * part) / PARTS,
    from[1] + ((to[1] - from[1]) * part) / PARTS,
  ];
  const step = (type: string, location: Spot, share: number) => ({
    ...{ distance: distance * share, duration: duration * share, name: 'شارع التجربة' },
    maneuver: { type, location },
  });
  return {
    ...{ distance, duration },
    geometry: { coordinates: Array.from({ length: PARTS + 1 }, (_, part) => point(part)) },
    legs: [
      {
        annotation: { duration: Array.from({ length: PARTS }, () => duration / PARTS) },
        steps: [step('depart', from, 1), step('arrive', to, 0)],
      },
    ],
  };
}

function answer(service: string, spots: Spot[]): object {
  const [first, last] = [spots[0], spots.at(-1)];
  if (!first || !last) return { code: 'InvalidQuery' };
  if (service === 'route') return { code: 'Ok', routes: [route(first, last)] };
  if (service === 'nearest') return { code: 'Ok', waypoints: [{ name: 'شارع التجربة', distance: 5 }] };
  // From everywhere to the first place: the only table that the server asks for.
  const ways = spots.map((spot) => way(spot, first));
  return {
    code: 'Ok',
    distances: ways.map(({ distance }) => [distance]),
    durations: ways.map(({ duration }) => [duration]),
    sources: spots.map(() => ({ distance: 0 })),
  };
}

export async function startStraightStreets(): Promise<{ url: string; close(): Promise<void> }> {
  const server = createServer((request, response) => {
    const [, service = '', , , places = ''] = new URL(request.url ?? '/', 'http://localhost').pathname.split(
      '/',
    );
    const spots = places.split(';').map((place) => place.split(',').map(Number) as Spot);
    const body = answer(service, places ? spots : []);
    response.writeHead(200, { 'Content-Type': 'application/json' }).end(JSON.stringify(body));
  });
  await new Promise<void>((done, fail) => server.once('error', fail).listen(0, '127.0.0.1', done));
  return {
    url: `http://127.0.0.1:${(server.address() as AddressInfo).port}`,
    async close() {
      server.closeAllConnections();
      await new Promise((done) => server.close(done));
    },
  };
}
