// What the acceptance tests of S-012 share: an Azaz with prices, and a server that shows its codes.
import { startTestEnvironment, type TestEnvironment } from '@nawaina/test-environment';
import { type Point, RATES } from '@nawaina/test-environment/city';
import { good, openCity, sendPosition } from '@nawaina/test-environment/rides';
import { openAccount, type Staff } from '@nawaina/test-environment/staff';
import { fare } from '../../src/prices/fare.ts';

/** `calls`: with a relay, so that two phones can talk (S-025). */
export async function startRides({ calls = false } = {}) {
  const nawaina = await startTestEnvironment({ city: true, development: true, calls });
  const owner: Staff = await openAccount(nawaina, 'owner', 'سليم المجرّب');
  await openCity(nawaina, owner);
  const routingUrl = nawaina.routing?.url ?? '';

  /** What the routing server itself says about the best way through these places. */
  async function way(...places: Point[]): Promise<{ metres: number; seconds: number }> {
    const through = places.map(({ longitude, latitude }) => `${longitude},${latitude}`).join(';');
    const answer = await fetch(`${routingUrl}/route/v1/driving/${through}?overview=false`);
    const { routes } = (await answer.json()) as {
      routes: { legs: { distance: number; duration: number }[] }[];
    };
    const legs = routes[0]?.legs ?? [];
    const sum = (of: 'distance' | 'duration') => legs.reduce((all, leg) => all + Math.round(leg[of]), 0);
    return { metres: sum('distance'), seconds: sum('duration') };
  }
  /** What such a way costs by the tariff of the tests. All places of the tests lie inside the border. */
  const cost = ({ metres, seconds }: { metres: number; seconds: number }) =>
    fare(RATES, { metresInside: metres, metresOutside: 0, seconds });

  return { nawaina, owner, way, cost, routingUrl, close: () => nawaina.close() };
}
export type Rides = Awaited<ReturnType<typeof startRides>>;

/** Sends the place of each every few seconds, as a phone at work does. Returns how to stop. */
export function keepSending(
  nawaina: TestEnvironment,
  who: { captain: Parameters<typeof sendPosition>[1]; place: Point }[],
): () => Promise<void> {
  let isOver = false;
  let stop = () => {};
  const stopped = new Promise<void>((done) => {
    stop = done;
  });
  const sending = (async () => {
    while (!isOver) {
      // The server may be away at the moment.
      await Promise.all(
        who.map(({ captain, place }) => sendPosition(nawaina, captain, place).catch(() => {})),
      );
      await Promise.race([stopped, new Promise((done) => setTimeout(done, 5_000))]);
    }
  })();
  return async () => {
    isOver = true;
    stop();
    await sending;
  };
}

export { good };
