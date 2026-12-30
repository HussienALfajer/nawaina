// S-018, AC-10: another car. Sentence 17 of what the owner approved.
import type { TestEnvironment } from '@nawaina/test-environment';
import { type About, good, linesOf, newPlate, office } from '@nawaina/test-environment/captains';
import {
  act,
  clearStreets,
  HERE,
  newCustomer,
  offerOf,
  orderNow,
  rideIn,
  rideOf,
  ring,
  setAtWork,
  THERE,
  works,
} from '@nawaina/test-environment/rides';
import type { Staff } from '@nawaina/test-environment/staff';
import {
  aboutMe,
  acceptCar,
  acceptChange,
  anotherCar,
  changesOf,
  nameCar,
  newWorking,
  nowOf,
  rejectCar,
  sendChange,
  sendNewer,
  type Working,
} from '@nawaina/test-environment/working';
import { afterAll, beforeAll, beforeEach, expect, test } from 'vitest';
import { startWorkingOffice } from './world.ts';

let nawaina: TestEnvironment;
let reviewer: Staff;
let close: () => Promise<void>;
beforeAll(async () => {
  ({ nawaina, reviewer, close } = await startWorkingOffice());
});
afterAll(() => close?.());
beforeEach(() => clearStreets(nawaina));

const hyundai = (more: Partial<About['car']> = {}): About['car'] => ({
  ...{ type: 'taxi', model: 'هيونداي أفانتي 2014', colour: 'أصفر', plate: newPlate(), isOwn: true },
  ...more,
});
/** What the captain's own page says about their car. */
const carOf = async (captain: Working) => (await aboutMe(nawaina, captain)).car;
const shown = ({ type, model, colour, plate }: About['car']) => ({ vehicleType: type, model, colour, plate });
const kindsOf = async (captain: Working) =>
  (
    await nawaina.query<{ kind: string }>(
      `select kind from documents where captain_id = $1 and state = 'accepted'`,
      [captain.id],
    )
  )
    .map(({ kind }) => kind)
    .sort();

test('AC-10 the old car counts until the reviewer has accepted papers and car, and earlier rides keep theirs', async () => {
  const captain = await newWorking(nawaina, reviewer);
  const customer = await newCustomer(nawaina);
  const old = shown(captain.about.car);
  const { id, price } = await rideIn(nawaina, 'in_progress', { customer, captain });
  good(await act(nawaina, captain, id, 'finish', { place: THERE, received: price }));

  const car = hyundai();
  const named = good<Awaited<ReturnType<typeof aboutMe>>>(await nameCar(nawaina, captain, car));
  expect(named.change?.papers.map(({ kind, state }) => `${kind} ${state}`).sort()).toEqual([
    ...['carPapers missing', 'carPhotos missing', 'insurance missing'],
  ]);
  // Nobody reviews half of it.
  expect((await sendChange(nawaina, captain)).status).toBe(409);
  expect((await changesOf(nawaina, reviewer)).cars.map((one) => one.captain.id)).not.toContain(captain.id);
  const change = await anotherCar(nawaina, reviewer, captain, car, { accepts: false });
  expect(change).toMatchObject({ car, captain: { name: captain.name } });
  expect(await acceptCar(nawaina, reviewer, change)).toMatchObject({ status: 409 });
  expect(await carOf(captain)).toEqual(old);

  const ready = await acceptChange(nawaina, reviewer, captain);
  // Two of them are one change.
  const answers = await Promise.all([1, 2].map(() => acceptCar(nawaina, reviewer, ready)));
  expect(answers.filter(({ status }) => status < 300)).toHaveLength(1);
  expect(answers.find(({ status }) => status >= 300)).toMatchObject({
    body: { code: 'application_changed' },
  });
  expect(await carOf(captain)).toEqual(shown(car));
  expect(await aboutMe(nawaina, captain)).toMatchObject({ change: null });
  const now = good(await rideOf(nawaina, customer, id));
  expect(now.captain).toMatchObject(old);
  // Neither the papers of the old car are left, nor a second one of a kind.
  expect(await kindsOf(captain)).toEqual([
    ...['agreement', 'carPapers', 'carPhotos', 'criminalRecord', 'drivingLicence', 'identityCard'],
    ...['insurance', 'portrait'],
  ]);
  const [line] = await linesOf(nawaina);
  expect(line).toMatchObject({ action: 'car_changed', subject: captain.id, staff_id: reviewer.id });

  const next = await rideIn(nawaina, 'accepted', { customer, captain });
  expect(good(await rideOf(nawaina, customer, next.id)).captain).toMatchObject(shown(car));
  expect(good(await rideOf(nawaina, customer, id)).captain).toMatchObject(old);
  // The panel says the same of both.
  expect(JSON.stringify(good(await office(nawaina, reviewer, 'GET', `captains/${captain.id}`)))).toContain(
    car.plate,
  );
});

test('AC-10 during a ride the change waits for its end', async () => {
  const captain = await newWorking(nawaina, reviewer);
  const customer = await newCustomer(nawaina);
  const old = shown(captain.about.car);
  const { id, price } = await rideIn(nawaina, 'in_progress', { customer, captain });
  const car = hyundai();
  good(await acceptCar(nawaina, reviewer, await anotherCar(nawaina, reviewer, captain, car)));
  expect(good(await rideOf(nawaina, customer, id)).captain).toMatchObject(old);
  expect(await carOf(captain)).toEqual(old);
  // It is decided, so nobody finds it in the list a second time.
  expect((await changesOf(nawaina, reviewer)).cars.map((one) => one.captain.id)).not.toContain(captain.id);

  good(await act(nawaina, captain, id, 'finish', { place: THERE, received: price }));
  expect(await carOf(captain)).toEqual(shown(car));
  expect(await nowOf(nawaina, captain)).toMatchObject({ atWork: true, news: null });
  expect(good(await rideOf(nawaina, customer, id)).captain).toMatchObject(old);
  expect((await rideIn(nawaina, 'accepted', { customer, captain })).id).toBeTruthy();
});

test('AC-10 when another captain is at work with the new car, this one is taken off work and told why', async () => {
  const [captain, busy] = [await newWorking(nawaina, reviewer), await newWorking(nawaina, reviewer)];
  const car = { ...busy.about.car, isOwn: false };
  good(await setAtWork(nawaina, busy));
  good(await setAtWork(nawaina, captain));
  good(await acceptCar(nawaina, reviewer, await anotherCar(nawaina, reviewer, captain, car)));
  expect(await carOf(captain)).toEqual(shown(car));
  expect(await nowOf(nawaina, captain)).toMatchObject({ atWork: false, news: 'car_busy' });
  expect(await nowOf(nawaina, busy)).toMatchObject({ atWork: true });
  expect(await setAtWork(nawaina, captain)).toMatchObject({ body: { code: 'car_busy' } });
  good(await setAtWork(nawaina, busy, false));
  good(await setAtWork(nawaina, captain));
  expect(await nowOf(nawaina, captain)).toMatchObject({ atWork: true, news: null });

  // The same when the change had to wait for a ride.
  const third = await newWorking(nawaina, reviewer);
  const customer = await newCustomer(nawaina);
  const { id } = await rideIn(nawaina, 'accepted', { customer, captain: third });
  good(await acceptCar(nawaina, reviewer, await anotherCar(nawaina, reviewer, third, car)));
  good(await act(nawaina, third, id, 'withdraw'));
  expect(await nowOf(nawaina, third)).toMatchObject({ atWork: false, news: 'car_busy' });
});

test('AC-10 an offer for the old car does not become a ride with the new one', async () => {
  const captain = await newWorking(nawaina, reviewer);
  const change = await anotherCar(nawaina, reviewer, captain, hyundai({ type: 'private' }));
  await works(nawaina, captain, HERE);
  const customer = await newCustomer(nawaina);
  await orderNow(nawaina, customer);
  await ring(nawaina, captain);
  good(await acceptCar(nawaina, reviewer, change));
  expect(await offerOf(nawaina, captain)).toBeNull();
  // Somebody who ordered a taxi gets no private car.
  await new Promise((done) => setTimeout(done, 2_000));
  expect(await offerOf(nawaina, captain)).toBeNull();
});

test('AC-10 the database refuses a private car without its permit', async () => {
  const captain = await newWorking(nawaina, reviewer);
  const car = hyundai({ type: 'private', isOwn: false });
  const change = await anotherCar(nawaina, reviewer, captain, car, { accepts: false });
  expect(change.papers.map(({ kind }) => kind).sort()).toEqual([
    ...['carPapers', 'carPhotos', 'insurance', 'ownerConsent', 'ownerIdentityCard', 'transportPermit'],
  ]);
  const ready = await acceptChange(nawaina, reviewer, captain);
  await nawaina.query(
    `delete from document_pictures where document_id in
       (select id from documents where car_change_id = $1 and kind = 'transportPermit')`,
    [ready.id],
  );
  await nawaina.query(`delete from documents where car_change_id = $1 and kind = 'transportPermit'`, [
    ready.id,
  ]);
  await expect(
    nawaina.query(
      `update car_changes set state = 'accepted', car_checked_by = $1, car_checked_at = now(),
         decided_by = $1, decided_at = now() where id = $2`,
      [reviewer.id, ready.id],
    ),
  ).rejects.toThrow();
  expect((await acceptCar(nawaina, reviewer, ready)).status).toBe(409);
  expect(await carOf(captain)).toEqual(shown(captain.about.car));
});
test('AC-10 a rejected change says why, and its papers go at once; one left alone goes after its days', async () => {
  const captain = await newWorking(nawaina, reviewer);
  const change = await anotherCar(nawaina, reviewer, captain, hyundai(), { accepts: false });
  expect((await rejectCar(nawaina, reviewer, change, ' ')).status).toBe(400);
  good(await rejectCar(nawaina, reviewer, change, 'الصورة لا تظهر اللوحة'));
  expect(await aboutMe(nawaina, captain)).toMatchObject({
    ...{ car: shown(captain.about.car), change: { state: 'rejected', reason: 'الصورة لا تظهر اللوحة' } },
  });
  const papers = (id: string) => nawaina.query('select from documents where car_change_id = $1', [id]);
  expect(await papers(change.id)).toHaveLength(0);
  expect((await kindsOf(captain)).length).toBeGreaterThan(5);

  // Again, and then forgotten.
  good(await nameCar(nawaina, captain, hyundai()));
  await sendNewer(nawaina, captain, 'insurance', { ofChange: true });
  const [open] = await nawaina.query<{ id: string }>(
    `update car_changes set changed_at = changed_at - interval '31 days'
     where captain_id = $1 and state = 'draft' returning id`,
    [captain.id],
  );
  await nawaina.stopServer();
  await nawaina.startServer();
  for (const deadline = Date.now() + 15_000; (await papers(open?.id ?? '')).length > 0; ) {
    if (Date.now() > deadline) throw new Error('The papers of a forgotten change are still there');
    await new Promise((done) => setTimeout(done, 100));
  }
  expect((await aboutMe(nawaina, captain)).change).toBeNull();
  const [row] = await nawaina.query('select plate, model from car_changes where id = $1', [open?.id]);
  expect(row).toEqual({ plate: null, model: null });
});

test('AC-10 another plate in the draft takes its papers away, a corrected colour does not', async () => {
  const captain = await newWorking(nawaina, reviewer);
  const car = hyundai();
  good(await nameCar(nawaina, captain, car));
  await sendNewer(nawaina, captain, 'insurance', { ofChange: true });
  const stateOf = async () =>
    (await aboutMe(nawaina, captain)).change?.papers.find(({ kind }) => kind === 'insurance')?.state;
  good(await nameCar(nawaina, captain, { ...car, colour: 'أبيض' }));
  expect(await stateOf()).toBe('sent');
  good(await nameCar(nawaina, captain, { ...car, plate: newPlate() }));
  expect(await stateOf()).toBe('missing');
  // The insurance of the present car was never touched.
  expect(await kindsOf(captain)).toContain('insurance');
});
