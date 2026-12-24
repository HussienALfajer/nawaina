// S-005, AC-6, AC-7 and AC-9 to AC-12: time, parts of a line, states and their trace.
import { randomUUID } from 'node:crypto';
import pg from 'pg';
import { afterAll, beforeAll, describe, expect, test } from 'vitest';
import { type ClaimState, claimSeats, type NewClaim, type SeatClaim } from '../../src/seats/seats.ts';
import { changeSetting } from '../../src/settings/settings.ts';
import {
  CHECK_BROKEN,
  customer,
  device,
  employee,
  FROM,
  inMinutes,
  insertPastOurCode,
  key,
  NO_RIGHT,
  office,
  type Seats,
  SYSTEM,
  startSeats,
} from './world.ts';

let seats: Seats;
beforeAll(async () => {
  seats = await startSeats();
});
afterAll(async () => {
  await seats?.expectOneOwnerEach();
  await seats?.close();
});

const TAKEN = { code: 'seats_taken' };
const EXPIRED = { code: 'claim_expired', status: 409 };
const NOT_POSSIBLE = { code: 'transition_refused', status: 409 };
const INVALID = { code: 'validation_failed', status: 400 };

async function asServer<T>(work: (client: pg.Client) => Promise<T>): Promise<T> {
  const client = new pg.Client({ connectionString: seats.nawaina.serverDatabaseUrl });
  await client.connect();
  try {
    return await work(client);
  } finally {
    await client.end();
  }
}

describe('AC-6: a countdown that ended', () => {
  test('INV-1 COACH-2 the next customer gets the seat, and the first one hears it', async () => {
    const departureId = await seats.departure();
    const [first, second] = [customer(), customer()];
    const late = await seats.claim({ departureId, seats: ['1'], holder: first, maker: first });
    await seats.runOut(late);
    const taken = await seats.claim({ departureId, seats: ['1'], holder: second, maker: second });
    expect(taken).toMatchObject([{ seat: '1', holder: second, isValid: true }]);

    const finish = { to: 'awaiting_payment', until: inMinutes(60), channel: 'app' } as const;
    const before = await seats.saved(departureId);
    await expect(seats.change(late, { ...finish, maker: first })).rejects.toMatchObject(EXPIRED);
    expect(await seats.saved(departureId)).toEqual(before);
    expect(await seats.change(taken, { ...finish, maker: second })).toMatchObject([
      { state: 'awaiting_payment', holder: second, isValid: true },
    ]);
  });

  test('D-036 a hold that ran out is not revived, even while its seat is free', async () => {
    const departureId = await seats.departure();
    const claims = await seats.claim({ departureId, seats: ['1'] });
    await seats.runOut(claims);
    const finish = { to: 'awaiting_payment', until: inMinutes(60), channel: 'app' } as const;
    await expect(seats.change(claims, { ...finish, maker: customer() })).rejects.toMatchObject(EXPIRED);
    await expect(seats.release(claims)).rejects.toMatchObject(EXPIRED);
  });

  test('COACH-6 of two seats changed together, one that ran out stops both', async () => {
    const departureId = await seats.departure();
    const claims = await seats.claim({ departureId, seats: ['1', '2'] });
    await seats.runOut(claims.slice(0, 1));
    const before = await seats.saved(departureId);
    await expect(
      seats.change(claims, {
        ...{ to: 'awaiting_payment', until: inMinutes(60) },
        ...{ channel: 'app', maker: customer() },
      }),
    ).rejects.toMatchObject(EXPIRED);
    expect(await seats.saved(departureId)).toEqual(before);
  });
});

describe('AC-7: a payment that was declared', () => {
  test('COACH-3 keeps the seat a week after the deadline', async () => {
    const departureId = await seats.departure();
    const claims = await seats.claim({ departureId, seats: ['1'], ...FROM.phone() });
    await seats.change(claims, { to: 'payment_submitted', channel: 'app', maker: customer() });
    await seats.timePasses(claims, '7 days 1 hour');
    await expect(seats.claim({ departureId, seats: ['1'] })).rejects.toMatchObject(TAKEN);
    expect(await seats.change(claims, { to: 'sold', channel: 'counter', maker: employee() })).toMatchObject([
      { state: 'sold', isValid: true, until: null },
    ]);
  });

  test('COACH-3 an unpaid booking of the same age is free', async () => {
    const departureId = await seats.departure();
    const claims = await seats.claim({ departureId, seats: ['1'], ...FROM.phone() });
    await seats.timePasses(claims, '7 days 1 hour');
    expect(await seats.claim({ departureId, seats: ['1'] })).toMatchObject([{ isValid: true }]);
  });

  test.each(['payment_submitted', 'sold', 'allotted'])(
    'COACH-3 the database refuses an end by time for %s',
    async (state) => {
      const departureId = await seats.departure();
      const holder = device();
      await asServer(async (client) => {
        for (const end of [`clock_timestamp() + interval '1 hour'`, `'infinity'`]) {
          const valid = `tstzrange(clock_timestamp(), ${end})`;
          await expect(
            insertPastOurCode(client, { departureId, state, holder, valid }),
          ).rejects.toMatchObject({ code: CHECK_BROKEN });
        }
        const id = await insertPastOurCode(client, { departureId, state, holder });
        await expect(
          client.query(
            `update seat_claims set valid = tstzrange(lower(valid), clock_timestamp()) where id = $1`,
            [id],
          ),
        ).rejects.toMatchObject({ code: CHECK_BROKEN });
      });
    },
  );

  test.each(['held', 'awaiting_payment', 'blocked'])(
    'COACH-11 the database refuses %s without an end',
    async (state) => {
      const departureId = await seats.departure();
      await asServer(async (client) => {
        for (const end of ['null', `'infinity'`]) {
          const valid = `tstzrange(clock_timestamp(), ${end})`;
          await expect(insertPastOurCode(client, { departureId, state, valid })).rejects.toMatchObject({
            code: CHECK_BROKEN,
          });
        }
      });
    },
  );

  test('COACH-3 only a person decides about it: a program can neither sell nor free the seat', async () => {
    const departureId = await seats.departure();
    const claims = await seats.claim({ departureId, seats: ['1'], ...FROM.phone() });
    await seats.change(claims, { to: 'payment_submitted', channel: 'app', maker: customer() });
    const before = await seats.saved(departureId);
    await expect(
      seats.change(claims, { to: 'sold', channel: 'counter', maker: SYSTEM }),
    ).rejects.toMatchObject(NOT_POSSIBLE);
    await expect(seats.release(claims, { maker: SYSTEM, reason: 'Too late' })).rejects.toMatchObject(
      NOT_POSSIBLE,
    );
    expect(await seats.saved(departureId)).toEqual(before);
  });

  test('F027 a sold seat that is cancelled goes to the next person', async () => {
    const departureId = await seats.departure();
    const claims = await seats.claim({ departureId, seats: ['1'], ...FROM.counter() });
    expect(await seats.release(claims)).toMatchObject([
      { state: 'sold', isValid: false, releasedAt: expect.any(Date) },
    ]);
    expect(await seats.claim({ departureId, seats: ['1'] })).toMatchObject([{ isValid: true }]);
  });
});

describe('AC-9: how long a hold lasts', () => {
  const secondsOf = async (claims: SeatClaim[]) => {
    const [row] = await seats.query<{ seconds: number }>(
      `select extract(epoch from upper(valid) - lower(valid))::float as seconds from seat_claims where id = $1`,
      [claims[0]?.id],
    );
    return row?.seconds;
  };
  const change = (value: number) =>
    changeSetting(seats.db, {
      ...{ name: 'seatHoldMinutes', value, madeBy: randomUUID(), reason: 'Tried in a test' },
    });

  test('COACH-2 a new hold follows the setting, and a running one keeps its time', async () => {
    const departureId = await seats.departure();
    const before = await seats.claim({ departureId, seats: ['1'] });
    const until = before[0]?.until;
    expect(await secondsOf(before)).toBe(600);
    await change(5);
    try {
      expect(await secondsOf(await seats.claim({ departureId, seats: ['2'] }))).toBe(300);
      expect(await secondsOf(before)).toBe(600);
      expect(until?.getTime()).toBeGreaterThan(Date.now() + 9 * 60_000);
    } finally {
      await change(10);
    }
  });

  test.each([0, -1, 0.5, Number.NaN])('a hold of %d minutes cannot be set', async (value) => {
    await expect(change(value)).rejects.toMatchObject(INVALID);
  });

  test('COACH-2 nobody chooses the length of their own hold', async () => {
    const departureId = await seats.departure();
    await expect(seats.claim({ departureId, seats: ['1'], until: inMinutes(600) })).rejects.toMatchObject(
      INVALID,
    );
  });

  test.each([
    ['a sale with an end', FROM.counter, inMinutes(60)],
    ['a phone booking without a deadline', FROM.phone, undefined],
    ['a phone booking whose deadline has passed', FROM.phone, inMinutes(-1)],
  ])('COACH-3 %s is refused', async (_, from, until) => {
    const departureId = await seats.departure();
    const before = await seats.saved(departureId);
    await expect(seats.claim({ departureId, seats: ['1'], ...from(), until })).rejects.toMatchObject(INVALID);
    expect(await seats.saved(departureId)).toEqual(before);
  });

  test('COACH-3 the customer cannot finish a hold with a deadline that has passed', async () => {
    const departureId = await seats.departure();
    const claims = await seats.claim({ departureId, seats: ['1'] });
    // The hold began ten minutes before this deadline, so only the clock shows that it is over.
    await seats.query(
      `update seat_claims set valid = tstzrange(lower(valid) - interval '10 minutes', upper(valid)) where id = $1`,
      [claims[0]?.id],
    );
    await expect(
      seats.change(claims, {
        ...{ to: 'awaiting_payment', until: inMinutes(-5) },
        ...{ channel: 'app', maker: customer() },
      }),
    ).rejects.toMatchObject(INVALID);
  });
});

describe('AC-10: Aleppo, Homs, Damascus', () => {
  const [ALEPPO_HOMS, HOMS_DAMASCUS, ALL] = [
    { first: 1, last: 1 },
    { first: 2, last: 2 },
    { first: 1, last: 2 },
  ];
  const line = () => seats.departure({ segments: 2, seats: ['11', '12'] });

  test('COACH-14 seat 12 sold to Homs is free from Homs, and not for the whole line', async () => {
    const departureId = await line();
    const seat = { departureId, seats: ['12'] };
    await seats.claim({ ...seat, ...FROM.counter(), segments: ALEPPO_HOMS });
    await expect(seats.claim({ ...seat, segments: ALL })).rejects.toMatchObject({ ...TAKEN, seats: ['12'] });
    expect(await seats.claim({ ...seat, segments: HOMS_DAMASCUS })).toMatchObject([
      { seat: '12', segments: HOMS_DAMASCUS, isValid: true },
    ]);
    for (const segments of [ALEPPO_HOMS, HOMS_DAMASCUS, ALL]) {
      await expect(seats.claim({ ...seat, segments })).rejects.toMatchObject(TAKEN);
    }
  });

  test.each([
    ['a segment after the last one', { segments: { first: 2, last: 3 } }],
    ['a segment before the first one', { segments: { first: 0, last: 1 } }],
    ['no segment', { segments: { first: 2, last: 1 } }],
    ['half a segment', { segments: { first: 1, last: 1.5 } }],
    ['a seat that is not on the map', { seats: ['12', '50'] }],
    ['no seat', { seats: [] }],
    ['the same seat twice', { seats: ['12', '12'] }],
    ['a departure that does not exist', { departureId: randomUUID() }],
  ] satisfies [string, Partial<NewClaim>][])('COACH-7 %s is refused', async (_, wrong) => {
    const departureId = await line();
    const before = await seats.saved(departureId);
    await expect(
      seats.claim({ departureId, seats: ['12'], segments: ALEPPO_HOMS, ...wrong }),
    ).rejects.toMatchObject(INVALID);
    expect(await seats.saved(departureId)).toEqual(before);
  });
});

/** The table of docs/domain/coach.md, copied by hand so that a mistake in the code cannot hide in it. */
const TABLE: Record<string, string[]> = {
  available: ['held', 'awaiting_payment', 'sold', 'blocked', 'allotted'],
  held: ['awaiting_payment', 'available'],
  awaiting_payment: ['payment_submitted', 'sold', 'available'],
  payment_submitted: ['sold', 'available'],
  sold: ['available'],
  blocked: ['available'],
  allotted: ['sold', 'available'],
};
const STATES = Object.keys(TABLE);
const endOf = (state: string) =>
  ['awaiting_payment', 'blocked'].includes(state) ? { until: inMinutes(60) } : {};

describe('AC-11: the table of states', () => {
  const officeDevice = device();
  /** A claim in this state, reached by the way that the table allows. */
  async function claimIn(state: string, departureId: string): Promise<SeatClaim[]> {
    const start = (state === 'payment_submitted' ? 'awaiting_payment' : state) as ClaimState;
    const claims = await seats.claim({
      ...{ departureId, seats: ['1'], state: start, ...endOf(start), reason: 'Broken seat' },
      ...{ channel: 'counter', maker: employee(), holder: state === 'allotted' ? officeDevice : office() },
    });
    if (state !== 'payment_submitted') return claims;
    return seats.change(claims, { to: 'payment_submitted', channel: 'app', maker: customer() });
  }
  const move = (claims: SeatClaim[], from: string, to: string) => {
    const maker = from === 'allotted' ? officeDevice : employee();
    if (to === 'available') return seats.release(claims, { maker, reason: 'Wanted by the office' });
    return seats.change(claims, { to: to as ClaimState, ...endOf(to), channel: 'counter', maker });
  };

  test.each(STATES.flatMap((from) => STATES.map((to) => [from, to] as const)))(
    '%s → %s',
    async (from, to) => {
      const allowed = TABLE[from]?.includes(to);
      const departureId = await seats.departure();
      if (from === 'available') {
        // Nothing to release: a free seat has no claim.
        if (to === 'available') return;
        const wanted = {
          ...{ departureId, seats: ['1'], state: to as ClaimState, ...endOf(to), reason: 'Broken seat' },
          ...({ channel: 'counter', maker: employee(), holder: officeDevice } as const),
        };
        if (allowed) expect(await seats.claim(wanted)).toMatchObject([{ state: to, isValid: true }]);
        else await expect(seats.claim(wanted)).rejects.toMatchObject(NOT_POSSIBLE);
        return;
      }
      const claims = await claimIn(from, departureId);
      const before = await seats.saved(departureId);
      if (!allowed) {
        await expect(move(claims, from, to)).rejects.toMatchObject(NOT_POSSIBLE);
        expect(await seats.saved(departureId)).toEqual(before);
        return;
      }
      const moved = await move(claims, from, to);
      expect(moved).toMatchObject([
        to === 'available' ? { state: from, isValid: false } : { state: to, isValid: true },
      ]);
      const { trace } = await seats.saved(departureId);
      expect(trace.at(-1)).toMatchObject({ from_state: from, to_state: to });
      expect(trace.length).toBe(before.trace.length + 1);
    },
  );

  test('COACH-3 nothing is possible with a claim that was released', async () => {
    const departureId = await seats.departure();
    const claims = await claimIn('payment_submitted', departureId);
    await seats.release(claims);
    const before = await seats.saved(departureId);
    await expect(move(claims, 'payment_submitted', 'sold')).rejects.toMatchObject(NOT_POSSIBLE);
    await expect(seats.release(claims)).rejects.toMatchObject(NOT_POSSIBLE);
    expect(await seats.saved(departureId)).toEqual(before);
  });

  test('COACH-20 only the device that holds an allotted seat sells it', async () => {
    const departureId = await seats.departure();
    const claims = await claimIn('allotted', departureId);
    const before = await seats.saved(departureId);
    for (const maker of [device(), employee(officeDevice.id), customer(), SYSTEM]) {
      await expect(seats.change(claims, { to: 'sold', channel: 'device', maker })).rejects.toMatchObject(
        NOT_POSSIBLE,
      );
    }
    expect(await seats.saved(departureId)).toEqual(before);
    expect(await seats.change(claims, { to: 'sold', channel: 'device', maker: officeDevice })).toMatchObject([
      { state: 'sold' },
    ]);
  });

  test('COACH-20 only that device or an employee gives an allotted seat back', async () => {
    const departureId = await seats.departure();
    const claims = await claimIn('allotted', departureId);
    for (const maker of [device(), customer(), SYSTEM]) {
      await expect(seats.release(claims, { maker, reason: 'Offline' })).rejects.toMatchObject(NOT_POSSIBLE);
    }
    await seats.release(claims, { maker: employee(), reason: 'The device is lost' });
    const again = await claimIn('allotted', departureId);
    expect(
      await seats.release(again, { maker: officeDevice, channel: 'device', reason: undefined }),
    ).toMatchObject([{ isValid: false }]);
  });

  test('COACH-11 a block needs an employee and a reason', async () => {
    const departureId = await seats.departure();
    const block = {
      ...({ departureId, seats: ['1'], state: 'blocked', until: inMinutes(60) } as const),
      ...({ channel: 'counter', holder: office(), maker: employee() } as const),
    };
    const before = await seats.saved(departureId);
    for (const reason of [undefined, '', '  ']) {
      await expect(seats.claim({ ...block, reason })).rejects.toMatchObject(INVALID);
    }
    for (const maker of [SYSTEM, customer()]) {
      await expect(seats.claim({ ...block, maker, reason: 'Broken seat' })).rejects.toMatchObject(INVALID);
    }
    expect(await seats.saved(departureId)).toEqual(before);
    expect(await seats.claim({ ...block, reason: 'Broken seat' })).toMatchObject([{ state: 'blocked' }]);
  });

  test('INV-9 an employee needs a reason to release, a customer who leaves a hold needs none', async () => {
    const departureId = await seats.departure();
    const claims = await seats.claim({ departureId, seats: ['1'] });
    const before = await seats.saved(departureId);
    for (const reason of [undefined, '  ']) {
      await expect(seats.release(claims, { maker: employee(), reason })).rejects.toMatchObject(INVALID);
    }
    expect(await seats.saved(departureId)).toEqual(before);
    expect(
      await seats.release(claims, { maker: customer(), channel: 'app', reason: undefined }),
    ).toMatchObject([{ isValid: false }]);
  });
});

describe('AC-12: the trace', () => {
  test('INV-9 every claim, change and release leaves one line', async () => {
    const departureId = await seats.departure();
    const [person, clerk, manager] = [customer(), employee(), employee()];
    const started = Date.now();
    const claims = await seats.claim({ departureId, seats: ['1', '2'], holder: person, maker: person });
    await seats.change(claims, {
      ...{ to: 'awaiting_payment', until: inMinutes(60) },
      ...{ channel: 'app', maker: person },
    });
    await seats.change(claims.slice(0, 1), { to: 'sold', channel: 'counter', maker: clerk });
    await seats.release(claims.slice(0, 1), { maker: manager, channel: 'phone', reason: 'Fell ill' });

    const { trace } = await seats.saved(departureId);
    const line = (seat: string, from_state: string, to_state: string, more: object) =>
      expect.objectContaining({ seat, from_state, to_state, reason: null, ...more });
    const byPerson = { maker_type: 'customer', maker_id: person.id, channel: 'app' };
    expect(trace).toHaveLength(6);
    expect(trace).toEqual(
      expect.arrayContaining([
        line('1', 'available', 'held', byPerson),
        line('2', 'available', 'held', byPerson),
        line('1', 'held', 'awaiting_payment', byPerson),
        line('2', 'held', 'awaiting_payment', byPerson),
        line('1', 'awaiting_payment', 'sold', {
          ...{ maker_type: 'employee', maker_id: clerk.id, channel: 'counter' },
        }),
        line('1', 'sold', 'available', {
          ...{ maker_type: 'employee', maker_id: manager.id, channel: 'phone', reason: 'Fell ill' },
        }),
      ]),
    );
    // The clock of the database runs in a container on this computer, so it may differ a little.
    for (const { changed_at } of trace) {
      expect(Math.abs(changed_at.getTime() - started)).toBeLessThan(60_000);
    }
  });

  test('INV-9 a step that fails afterwards takes the claim and its line with it', async () => {
    const departureId = await seats.departure();
    const before = await seats.saved(departureId);
    await expect(
      seats.post(async (trx) => {
        const segments = { first: 1, last: 1 };
        await claimSeats(trx, key(), { departureId, seats: ['1'], segments, ...FROM.counter() });
        throw new Error('The booking could not be saved');
      }),
    ).rejects.toThrow('The booking could not be saved');
    expect(await seats.saved(departureId)).toEqual(before);
  });

  test.each([
    `update seat_claim_changes set reason = 'Another one'`,
    'delete from seat_claim_changes',
    'truncate seat_claim_changes',
    `update seat_requests set asked = '{}'`,
    'delete from seat_requests',
    'delete from seat_claims',
    // Whose seat it is, and which, never changes: that would be a sale without a trace.
    `update seat_claims set holder_id = gen_random_uuid()`,
    `update seat_claims set seat = '2'`,
    `update departure_seats set seat = '2'`,
    'delete from departure_seats',
  ])('INV-9 the role of the server cannot: %s', async (statement) => {
    const departureId = await seats.departure();
    await seats.claim({ departureId, seats: ['1'] });
    await asServer((client) => expect(client.query(statement)).rejects.toMatchObject({ code: NO_RIGHT }));
  });

  test('INV-9 the role of the server cannot choose the time of a line', async () => {
    const departureId = await seats.departure();
    const [claim] = await seats.claim({ departureId, seats: ['1'] });
    await asServer((client) =>
      expect(
        client.query(
          `insert into seat_claim_changes
             (claim_id, request_key, from_state, to_state, maker_type, maker_id, channel, changed_at)
           select id, request_key, 'held', 'sold', 'employee', gen_random_uuid(), 'counter', '2020-01-01'
           from seat_claims where id = $1`,
          [claim?.id],
        ),
      ).rejects.toMatchObject({ code: NO_RIGHT }),
    );
  });
});
