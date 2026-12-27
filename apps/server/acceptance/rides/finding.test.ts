// S-012, AC-3, AC-6 and AC-7: who is asked, for how long, and who is not asked. Sentence 16 of what the
// owner approved.
import {
  AROUND,
  accept,
  act,
  type Captain,
  type Customer,
  cancel,
  changeSetting,
  clearStreets,
  good,
  HERE,
  letTimePass,
  letTimePassFor,
  newCaptain,
  newCustomer,
  offerOf,
  orderNow,
  refuse,
  rideOf,
  ring,
  setAtWork,
  sleep,
  TOO_FAR,
  until,
  workOf,
  works,
} from '@nawaina/test-environment/rides';
import { afterAll, beforeAll, beforeEach, expect, test } from 'vitest';
import { keepSending, type Rides, startRides } from './world.ts';

let world: Rides;
let khaled: Customer;
let huda: Customer;
/** The first eight stand around the customer, the nearest by driving time first. */
let captains: Captain[];
let privateCar: Captain;
beforeAll(async () => {
  world = await startRides();
  [khaled, huda, privateCar, ...captains] = (await Promise.all([
    newCustomer(world.nawaina),
    newCustomer(world.nawaina, 'هدى'),
    newCaptain(world.nawaina, { vehicleType: 'private' }),
    ...Array.from({ length: 12 }, () => newCaptain(world.nawaina)),
  ])) as [Customer, Customer, Captain, ...Captain[]];
}, 120_000);
afterAll(() => world?.close());
beforeEach(() => clearStreets(world.nawaina));

const at = (index: number) => {
  const [captain, place] = [captains[index], AROUND[index]];
  if (!captain || !place) throw new Error(`there is no captain ${index}`);
  return { captain, place };
};
/** Who rings now, by their number in the list. */
async function ringing(): Promise<number[]> {
  const offers = await Promise.all(captains.map((captain) => offerOf(world.nawaina, captain)));
  return offers.flatMap((offer, index) => (offer ? [index] : []));
}
const rings = (who: number[], longest?: number) =>
  until(
    `the ring of ${who}`,
    async () => JSON.stringify((await ringing()).filter((one) => !missed.has(one))) === JSON.stringify(who),
    longest,
  );
/** An offer that ran out stays open for two seconds more, for an answer that is on its way. */
let missed = new Set<number>();

async function eightAndTheOthers() {
  const { nawaina } = world;
  missed = new Set();
  const [tooFar, offWork, onARide, stale] = captains.slice(8);
  if (!tooFar || !offWork || !onARide || !stale) throw new Error('twelve captains');
  // On a ride, and standing beside the customer.
  await works(nawaina, onARide, HERE);
  const other = await orderNow(nawaina, huda);
  good(await accept(nawaina, onARide, (await ring(nawaina, onARide)).id));
  await works(nawaina, offWork, HERE);
  good(await setAtWork(nawaina, offWork, false));
  await works(nawaina, stale, HERE);
  await letTimePassFor(nawaina, stale, 31);
  const standing = [
    ...Array.from({ length: 8 }, (_, index) => at(index)),
    { captain: tooFar, place: TOO_FAR },
    { captain: privateCar, place: HERE },
    { captain: onARide, place: HERE },
  ];
  await Promise.all(standing.map(({ captain, place }) => works(nawaina, captain, place)));
  const stop = keepSending(nawaina, standing);
  return { stop, other };
}

test('AC-3 the places of this test are what it says, by the routing server itself', async () => {
  const ways = await Promise.all(AROUND.map((place) => world.way(place, HERE)));
  for (const { metres } of ways) {
    expect(metres).toBeGreaterThan(300);
    expect(metres).toBeLessThan(2_900);
  }
  const seconds = ways.map((way) => way.seconds);
  expect(seconds).toEqual([...seconds].sort((one, other) => one - other));
  // Not the order of the metres, so that a search by distance fails.
  expect(ways.map(({ metres }) => metres)).not.toEqual(
    ways.map(({ metres }) => metres).sort((a, b) => a - b),
  );
  const far = await world.way(TOO_FAR, HERE);
  expect(far.metres).toBeGreaterThan(3_000);
  // By time and by the bird's way it would be among the first.
  expect(far.seconds).toBeLessThan(seconds[4] as number);
});

test('AC-3 three at a time, the nearest by driving time first: the next after 15 seconds', async () => {
  const { nawaina } = world;
  const { stop } = await eightAndTheOthers();
  try {
    const { id } = await orderNow(nawaina, khaled);
    const begun = Date.now();
    await rings([0, 1, 2]);
    // Only what is still running: the phone hides an offer whose time is over.
    const [offer] = await nawaina.query<{ seconds: number }>(
      `select extract(epoch from min(ends_at) - min(sent_at))::int as seconds from ride_offers where ride_id = $1`,
      [id],
    );
    expect(offer?.seconds).toBe(15);
    await sleep(begun + 13_000 - Date.now());
    expect(await ringing()).toEqual([0, 1, 2]);
    missed = new Set([0, 1, 2]);
    await rings([3, 4, 5], 6_000);
    expect(Date.now() - begun).toBeGreaterThan(14_500);
    missed = new Set([0, 1, 2, 3, 4, 5]);
    await rings([6, 7], 20_000);
    expect(Date.now() - begun).toBeGreaterThan(29_500);
    expect(await offerOf(nawaina, privateCar)).toBeNull();
    // Everybody was asked once, and nobody who is too far, off work, busy or silent.
    await sleep(3_000);
    const asked = await nawaina.query<{ captain: string; round: number }>(
      'select captain_id as captain, round from ride_offers where ride_id = $1 order by round, captain_id',
      [id],
    );
    const expected = [0, 1, 2, 3, 4, 5, 6, 7].map((index) => ({
      captain: at(index).captain.id,
      round: 1 + Math.floor(index / 3),
    }));
    expect(new Set(asked.map((one) => JSON.stringify(one)))).toEqual(
      new Set(expected.map((one) => JSON.stringify(one))),
    );
    expect(asked).toHaveLength(8);
  } finally {
    await stop();
  }
});

test('AC-3 the next three are asked as soon as all three refused, and no sooner', async () => {
  const { nawaina } = world;
  const { stop } = await eightAndTheOthers();
  const no = async (index: number) =>
    good(await refuse(nawaina, at(index).captain, (await ring(nawaina, at(index).captain)).id));
  try {
    const begun = Date.now();
    await orderNow(nawaina, khaled);
    await rings([0, 1, 2]);
    await no(2);
    await no(0);
    await sleep(1_500);
    expect(await ringing()).toEqual([1]);
    await no(1);
    await rings([3, 4, 5], 3_000);
    for (const index of [4, 5, 3]) await no(index);
    await rings([6, 7], 3_000);
    expect(Date.now() - begun).toBeLessThan(14_000);
  } finally {
    await stop();
  }
});

test('AC-3 a captain who comes to work while the search is on is asked too', async () => {
  const { nawaina } = world;
  await orderNow(nawaina, khaled);
  await sleep(1_500);
  await works(nawaina, at(4).captain, at(4).place);
  await ring(nawaina, at(4).captain, 5_000);
});

for (const isLast of [false, true]) {
  test(`AC-6 one second after the ${isLast ? 'last ' : ''}ring is empty an acceptance counts, four seconds after it does not`, async () => {
    const { nawaina } = world;
    const { captain, place } = at(0);
    // For the last ring a slow computer has the six seconds, and not only the one until five are left.
    await (isLast
      ? changeSetting(nawaina, 'shortestOfferSeconds', 1)
      : changeSetting(nawaina, 'offerSeconds', 5));
    try {
      for (const { late, counts } of [
        { late: 1_000, counts: true },
        { late: 4_000, counts: false },
      ]) {
        const { id } = await orderNow(nawaina, khaled);
        // Nobody was there for 84 of the 90 seconds, so this ring ends with the search.
        if (isLast) await letTimePass(nawaina, id, 84);
        await works(nawaina, captain, place);
        const offer = await ring(nawaina, captain, 5_000);
        expect(Date.parse(offer.endsAt) - Date.now()).toBeLessThan(6_500);
        await sleep(Date.parse(offer.endsAt) + late - Date.now());
        const answer = await accept(nawaina, captain, offer.id);
        const ride = good(await rideOf(nawaina, khaled, id));
        if (counts) {
          expect(answer).toMatchObject({ status: 200, body: { id, state: 'accepted' } });
          expect(ride.state).toBe('accepted');
        } else {
          expect(answer).toMatchObject({ status: 409, body: { code: 'offer_gone', reason: 'expired' } });
          expect(ride.state).toBe(isLast ? 'no_car' : 'searching');
        }
        if (ride.state !== 'no_car') good(await cancel(nawaina, khaled, id));
        good(await setAtWork(nawaina, captain, false));
      }
    } finally {
      await changeSetting(nawaina, 'offerSeconds', 15);
      await changeSetting(nawaina, 'shortestOfferSeconds', 5);
    }
  });
}

for (const how of ['refusing', 'missing'] as const) {
  test(`AC-6 ${how} 20 offers changes nothing in who is asked next`, async () => {
    const { nawaina } = world;
    const standing = [0, 1, 2, 3].map(at);
    await Promise.all(standing.map(({ captain, place }) => works(nawaina, captain, place)));
    const stop = keepSending(nawaina, standing);
    const nearest = at(0).captain;
    try {
      for (let time = 1; time <= 20; time += 1) {
        const { id } = await orderNow(nawaina, khaled);
        const offer = await ring(nawaina, nearest);
        if (how === 'refusing') good(await refuse(nawaina, nearest, offer.id));
        else {
          await letTimePass(nawaina, id, 20);
          await until('the end of the ring', async () => (await offerOf(nawaina, nearest)) === null);
          // «نعم، أنا هنا»
          good(await setAtWork(nawaina, nearest));
          await works(nawaina, nearest, at(0).place);
        }
        good(await cancel(nawaina, khaled, id));
      }
      await Promise.all(standing.map(({ captain, place }) => works(nawaina, captain, place)));
      const { id } = await orderNow(nawaina, khaled);
      missed = new Set();
      await rings([0, 1, 2]);
      good(await cancel(nawaina, khaled, id));
    } finally {
      await stop();
    }
  }, 120_000);
}

test('AC-7 after two missed offers the captain is asked, and leaves work after 2 minutes or says yes', async () => {
  const { nawaina } = world;
  const { captain, place } = at(0);
  const work = async () => good(await workOf(nawaina, captain));
  const miss = async () => {
    await works(nawaina, captain, place);
    const { id } = await orderNow(nawaina, khaled);
    await ring(nawaina, captain);
    await letTimePass(nawaina, id, 20);
    await until('the end of the ring', async () => (await work()).offer === null);
    good(await cancel(nawaina, khaled, id));
  };
  const missWithoutWord = async () => {
    const { id } = await orderNow(nawaina, khaled);
    await ring(nawaina, captain);
    await letTimePass(nawaina, id, 20);
    await until('the end of the ring', async () => (await work()).offer === null);
    good(await cancel(nawaina, khaled, id));
  };

  await miss();
  expect(await work()).toMatchObject({ atWork: true, asksIfHere: null });
  await missWithoutWord();
  const asked = await until(
    'the question',
    async () => (await work()).asksIfHere as { until: string } | null,
  );
  const left = Date.parse(asked.until) - Date.now();
  expect(left).toBeGreaterThan(110_000);
  expect(left).toBeLessThan(121_000);

  // «نعم، أنا هنا»
  expect(good(await setAtWork(nawaina, captain))).toMatchObject({ atWork: true, asksIfHere: null });
  await letTimePassFor(nawaina, captain, 125);
  await sleep(1_500);
  expect(await work()).toMatchObject({ atWork: true, asksIfHere: null });

  await miss();
  await missWithoutWord();
  await until('the question', async () => (await work()).asksIfHere);
  await letTimePassFor(nawaina, captain, 100);
  await sleep(1_500);
  expect(await work()).toMatchObject({ atWork: true });
  await letTimePassFor(nawaina, captain, 21);
  await until('the end of work', async () => (await work()).atWork === false);
  await orderNow(nawaina, khaled);
  await sleep(1_500);
  expect((await work()).offer).toBeNull();
});

test('AC-12 a captain who withdraws is not asked again, and the search starts anew at the same price', async () => {
  const { nawaina } = world;
  const standing = [0, 1].map(at);
  await Promise.all(standing.map(({ captain, place }) => works(nawaina, captain, place)));
  const [first, second] = standing.map(({ captain }) => captain) as [Captain, Captain];
  const { id, price } = await orderNow(nawaina, khaled);
  good(await refuse(nawaina, second, (await ring(nawaina, second)).id));
  good(await accept(nawaina, first, (await ring(nawaina, first)).id));
  // The 90 seconds of the first search are long over.
  await letTimePass(nawaina, id, 300);
  await Promise.all(standing.map(({ captain, place }) => works(nawaina, captain, place)));
  good(await act(nawaina, first, id, 'withdraw'));
  expect(good(await rideOf(nawaina, khaled, id))).toMatchObject({
    ...{ state: 'searching', price, captain: null, code: null },
  });
  // Asked again although they refused before: this is a new search.
  const offer = await ring(nawaina, second, 5_000);
  expect(offer.price).toBe(price);
  await sleep(1_500);
  expect(await offerOf(nawaina, first)).toBeNull();
  good(await refuse(nawaina, second, offer.id));
  await sleep(3_000);
  expect(await offerOf(nawaina, first)).toBeNull();
  expect(good(await rideOf(nawaina, khaled, id)).state).toBe('searching');
  await letTimePass(nawaina, id, 91);
  await until(
    'the end of the search',
    async () => good(await rideOf(nawaina, khaled, id)).state === 'no_car',
  );
});
