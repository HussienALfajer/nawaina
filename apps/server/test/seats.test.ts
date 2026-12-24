// What the acceptance tests of S-005 leave open.
import { randomUUID } from 'node:crypto';
import { sql } from 'kysely';
import { afterAll, beforeAll, expect, test } from 'vitest';
import {
  CHECK_BROKEN,
  customer,
  device,
  employee,
  FROM,
  inMinutes,
  key,
  type Seats,
  SYSTEM,
  startSeats,
  WHOLE_LINE,
} from '../acceptance/seats/world.ts';
import { isDatabaseUnavailable } from '../src/database/is-database-unavailable.ts';
import { asProblem } from '../src/database/refusal.ts';
import { claimSeats, releaseClaims } from '../src/seats/seats.ts';

let seats: Seats;
beforeAll(async () => {
  seats = await startSeats();
});
afterAll(async () => {
  await seats?.expectOneOwnerEach();
  await seats?.close();
});

const INVALID = { code: 'validation_failed', status: 400 };
const SOLD = { to: 'sold', channel: 'counter', maker: employee() } as const;

test('a claim that does not exist, is named twice or is no UUID is refused, and so is a key that is none', async () => {
  const departureId = await seats.departure();
  const [claim] = await seats.claim({ departureId, seats: ['1'], ...FROM.phone() });
  if (!claim) throw new Error('no claim');
  const before = await seats.saved(departureId);
  for (const claims of [
    [],
    [claim, claim],
    [claim, { ...claim, id: randomUUID() }],
    [{ ...claim, id: '1' }],
  ]) {
    await expect(seats.change(claims, SOLD)).rejects.toMatchObject(INVALID);
  }
  const noKey = { key: 'again' as ReturnType<typeof randomUUID> };
  await expect(seats.change([claim], SOLD, noKey)).rejects.toMatchObject(INVALID);
  await expect(seats.claim({ departureId, seats: ['2'] }, noKey)).rejects.toMatchObject(INVALID);
  await expect(seats.claim({ departureId: 'none', seats: ['2'] })).rejects.toMatchObject(INVALID);
  expect(await seats.saved(departureId)).toEqual(before);
});

test('INV-11 a repeated claim returns its answer also after the deadline it carried', async () => {
  const departureId = await seats.departure();
  // By the clock of the database, which decides. The clock of this computer can differ from it.
  const [soon] = await seats.query<{ until: Date }>(
    `select clock_timestamp() + interval '1.5 seconds' as until`,
  );
  const wanted = { departureId, seats: ['1'], ...FROM.phone(), until: soon?.until };
  const request = key();
  const claims = await seats.claim(wanted, request);
  // The deadline is part of what was asked, so moving time in the database would not test this.
  await seats.query('select pg_sleep_until($1::timestamptz)', [soon?.until]);
  expect(await seats.claim(wanted, request)).toMatchObject([{ id: claims[0]?.id, isValid: false }]);
});

test('INV-11 the order of the seats does not make it another request', async () => {
  const departureId = await seats.departure();
  const [request, person] = [key(), FROM.app()];
  const first = await seats.claim({ departureId, seats: ['1', '2'], ...person }, request);
  expect(await seats.claim({ departureId, seats: ['2', '1'], ...person }, request)).toEqual(first);
});

test('F055 one transaction frees a seat and takes another, or does neither', async () => {
  const departureId = await seats.departure();
  const old = await seats.claim({ departureId, seats: ['1'], ...FROM.counter() });
  const moveTo = (seat: string) =>
    seats.post(async (trx) => {
      await releaseClaims(trx, key(), {
        ...{ claimIds: old.map(({ id }) => id), channel: 'counter', maker: employee() },
        reason: 'Moved to another seat',
      });
      return claimSeats(trx, key(), { departureId, seats: [seat], segments: WHOLE_LINE, ...FROM.counter() });
    });
  await seats.claim({ departureId, seats: ['2'] });
  const before = await seats.saved(departureId);
  await expect(moveTo('2')).rejects.toMatchObject({ code: 'seats_taken', seats: ['2'] });
  expect(await seats.saved(departureId)).toEqual(before);
  expect(await moveTo('3')).toMatchObject([{ seat: '3', state: 'sold' }]);
  expect(await seats.claim({ departureId, seats: ['1'] })).toMatchObject([{ isValid: true }]);
});

test('a seat can be freed and taken again many times within one transaction', async () => {
  const departureId = await seats.departure();
  await seats.post(async (trx) => {
    for (let round = 0; round < 50; round++) {
      const [claim] = await claimSeats(trx, key(), {
        ...{ departureId, seats: ['1'], segments: WHOLE_LINE, ...FROM.counter() },
      });
      await releaseClaims(trx, key(), {
        ...{ claimIds: [claim?.id as string], channel: 'app', maker: customer() },
      });
    }
  });
  expect((await seats.saved(departureId)).trace.length).toBe(100);
});

test('COACH-3 only a clerk confirms or rejects a declared payment, not a device and not the customer', async () => {
  const departureId = await seats.departure();
  const person = customer();
  const booking = await seats.claim({ departureId, seats: ['1'], ...FROM.phone(), holder: person });
  await seats.change(booking, { to: 'payment_submitted', channel: 'app', maker: person });
  const before = await seats.saved(departureId);
  for (const maker of [person, device(), SYSTEM]) {
    const refused = { code: 'transition_refused', status: 409 };
    await expect(seats.change(booking, { ...SOLD, maker })).rejects.toMatchObject(refused);
    await expect(seats.release(booking, { maker, reason: 'Wanted' })).rejects.toMatchObject(refused);
  }
  expect(await seats.saved(departureId)).toEqual(before);
  expect(await seats.change(booking, SOLD)).toMatchObject([{ state: 'sold' }]);
});

test('COACH-3 the database refuses a release dated in the future, which would be an end by time', async () => {
  const departureId = await seats.departure();
  const [claim] = await seats.claim({ departureId, seats: ['1'], ...FROM.phone() });
  if (!claim) throw new Error('no claim');
  await seats.change([claim], { to: 'payment_submitted', channel: 'app', maker: customer() });
  const later = sql`clock_timestamp() + interval '1 minute'`;
  await expect(
    sql`with later as materialized (select ${later} as moment)
      update seat_claims set released_at = moment, valid = tstzrange(lower(valid), moment)
      from later where id = ${claim.id}`.execute(seats.db),
  ).rejects.toMatchObject({ code: CHECK_BROKEN, constraint: 'seat_claims_end' });
});

test('COACH-3 who comes too late hears that the hold is over, also when their deadline has passed as well', async () => {
  const departureId = await seats.departure();
  const claims = await seats.claim({ departureId, seats: ['1'] });
  await seats.runOut(claims);
  const finish = { to: 'awaiting_payment', channel: 'app', maker: customer() } as const;
  await expect(seats.change(claims, { ...finish, until: inMinutes(-5) })).rejects.toMatchObject({
    code: 'claim_expired',
  });
});

test('COACH-6 claims on two departures change together, as for a journey there and back', async () => {
  const [there, back] = [await seats.departure(), await seats.departure()];
  const claims = [
    ...(await seats.claim({ departureId: there, seats: ['1'], ...FROM.phone() })),
    ...(await seats.claim({ departureId: back, seats: ['1'], ...FROM.phone() })),
  ];
  expect((await seats.change(claims, SOLD)).map(({ state }) => state)).toEqual(['sold', 'sold']);
});

test('COACH-1 code that forgets the locks still hears that the seat is taken', async () => {
  const departureId = await seats.departure();
  await seats.claim({ departureId, seats: ['1'] });
  const error = await sql`
    insert into seat_claims (departure_id, seat, segments, state, channel, holder_type, holder_id, valid, request_key)
    select departure_id, seat, segments, 'sold', channel, holder_type, holder_id,
      tstzrange(clock_timestamp(), null), request_key
    from seat_claims where departure_id = ${departureId}`
    .execute(seats.db)
    .catch((error) => error);
  expect(asProblem(error)).toMatchObject({ code: 'seats_taken', status: 409 });
});

test('INV-11 a transaction ended by a deadlock leaves nothing, and may be sent again', async () => {
  const departureId = await seats.departure();
  let waiting = 0;
  let go = () => {};
  const both = new Promise<void>((done) => {
    go = done;
  });
  const claimInOrder = (order: string[]) =>
    seats.post(async (trx) => {
      for (const [index, seat] of order.entries()) {
        await claimSeats(trx, key(), { departureId, seats: [seat], segments: WHOLE_LINE, ...FROM.app() });
        if (index > 0) continue;
        if (++waiting === 2) go();
        await both;
      }
    });
  const settled = await Promise.allSettled([claimInOrder(['1', '2']), claimInOrder(['2', '1'])]);
  const failed = settled.flatMap((result) => (result.status === 'rejected' ? [result.reason] : []));
  expect(failed.map(({ code }) => code)).toEqual(['40P01']);
  expect(isDatabaseUnavailable(failed[0])).toBe(true);
  expect((await seats.saved(departureId)).claims.length).toBe(2);
});

test('COACH-2 a deadline is kept to the millisecond that was asked for', async () => {
  const departureId = await seats.departure();
  const until = inMinutes(90);
  const [claim] = await seats.claim({ departureId, seats: ['1'], ...FROM.phone(), until });
  expect(claim?.until).toEqual(until);
});
