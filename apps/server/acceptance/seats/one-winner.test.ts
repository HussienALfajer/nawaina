// S-005, AC-1 to AC-5 and AC-8: many requests at the same moment, and one request many times.
import pg from 'pg';
import { afterAll, beforeAll, describe, expect, test, vi } from 'vitest';
import { claimSeats, releaseClaims } from '../../src/seats/seats.ts';
import {
  customer,
  employee,
  FROM,
  inMinutes,
  insertPastOurCode,
  key,
  OVERLAPS,
  outcomes,
  race,
  type Seats,
  startSeats,
  WHOLE_LINE,
} from './world.ts';

let seats: Seats;
beforeAll(async () => {
  seats = await startSeats();
});
afterAll(async () => {
  await seats?.expectOneOwnerEach();
  await seats?.close();
});

/** PostgreSQL's code for two transactions that wait for each other. */
const DEADLOCK = '40P01';
const CHANNELS = [FROM.app, FROM.counter, FROM.phone, FROM.device];

describe('AC-1: one free seat', () => {
  test('INV-1 COACH-1 of 50 claims through all four channels one succeeds', async () => {
    const departureId = await seats.departure({ seats: ['11', '12', '13'] });
    const { won, lost } = await race(
      Array.from({ length: 50 }, (_, index) =>
        seats.claim({ departureId, seats: ['12'], ...CHANNELS[index % 4]?.() }),
      ),
    );
    expect(won.length).toBe(1);
    expect(won[0]).toMatchObject([{ seat: '12', isValid: true }]);
    expect(lost).toEqual(Array(49).fill({ code: 'seats_taken', seats: ['12'] }));
    const saved = await seats.saved(departureId);
    expect(saved.claims.map(({ id }) => id)).toEqual([won[0]?.[0]?.id]);
    expect(saved.trace.length).toBe(1);
  });
});

describe('AC-2: code that skips every check and lock', () => {
  const connect = async () => {
    const client = new pg.Client({ connectionString: seats.nawaina.serverDatabaseUrl });
    await client.connect();
    return client;
  };

  test('COACH-1 PostgreSQL refuses a second claim that overlaps, one after the other', async () => {
    const departureId = await seats.departure({ segments: 2 });
    const client = await connect();
    try {
      await insertPastOurCode(client, { departureId, segments: '[1,2)' });
      await expect(insertPastOurCode(client, { departureId, segments: '[1,3)' })).rejects.toMatchObject({
        code: OVERLAPS,
      });
      // Another segment, and another seat, are not the same place.
      await insertPastOurCode(client, { departureId, segments: '[2,3)' });
      await insertPastOurCode(client, { departureId, seat: '2', segments: '[1,3)' });
    } finally {
      await client.end();
    }
  });

  test('COACH-1 PostgreSQL refuses it at the same moment too', async () => {
    const clients = await Promise.all([connect(), connect()]);
    try {
      for (let round = 0; round < 20; round++) {
        const departureId = await seats.departure();
        const { succeeded, refused } = await outcomes(
          clients.map((client) => insertPastOurCode(client, { departureId })),
        );
        expect(succeeded.length).toBe(1);
        // Without locks each can wait for the other. PostgreSQL then ends one of them as a deadlock.
        expect([OVERLAPS, DEADLOCK]).toContain(refused[0]);
        expect((await seats.saved(departureId)).claims.length).toBe(1);
      }
    } finally {
      await Promise.all(clients.map((client) => client.end()));
    }
  });

  test('COACH-1 PostgreSQL refuses a late sale after somebody else took the seat', async () => {
    const departureId = await seats.departure();
    const first = await seats.claim({ departureId, seats: ['1'] });
    await seats.runOut(first);
    await seats.claim({ departureId, seats: ['1'] });
    const client = await connect();
    try {
      await expect(
        client.query(
          `update seat_claims set state = 'sold', valid = tstzrange(lower(valid), null) where id = $1`,
          [first[0]?.id],
        ),
      ).rejects.toMatchObject({ code: OVERLAPS });
    } finally {
      await client.end();
    }
  });
});

describe('AC-3 and AC-4: several seats together', () => {
  test('COACH-6 of 40 claims for 1 and 2, half of them for 2 and 1, one gets both', async () => {
    for (let round = 0; round < 5; round++) {
      const departureId = await seats.departure();
      const { won, lost } = await race(
        Array.from({ length: 40 }, (_, index) =>
          seats.claim({
            departureId,
            seats: index % 2 ? ['1', '2'] : ['2', '1'],
            ...CHANNELS[(index >> 1) % 4]?.(),
          }),
        ),
      );
      expect(won.length).toBe(1);
      expect(won[0]?.map(({ seat }) => seat).sort()).toEqual(['1', '2']);
      // No deadlock, and everybody hears of both seats.
      expect(lost.map(({ code }) => code)).toEqual(Array(39).fill('seats_taken'));
      for (const { seats: taken } of lost) expect([...taken].sort()).toEqual(['1', '2']);
      expect((await seats.saved(departureId)).claims.length).toBe(2);
    }
  });

  test('COACH-6 with seat 5 sold, a claim for 4, 5 and 6 takes none and names 5', async () => {
    const departureId = await seats.departure({ seats: ['4', '5', '6'] });
    await seats.claim({ departureId, seats: ['5'], ...FROM.counter() });
    const before = await seats.saved(departureId);
    await expect(seats.claim({ departureId, seats: ['4', '5', '6'] })).rejects.toMatchObject({
      code: 'seats_taken',
      status: 409,
      seats: ['5'],
    });
    expect(await seats.saved(departureId)).toEqual(before);
    expect(await seats.claim({ departureId, seats: ['4', '6'] })).toHaveLength(2);
  });
});

describe('AC-5: one request many times', () => {
  const REUSED = { code: 'idempotency_key_reused', status: 409 };
  const FINISH = {
    ...({ to: 'awaiting_payment', until: inMinutes(60) } as const),
    ...({ channel: 'app', maker: customer() } as const),
  };

  test('INV-11 50 simultaneous claims with one key are one claim, and all answers name it', async () => {
    const departureId = await seats.departure();
    const [request, wanted] = [key(), { departureId, seats: ['1', '2'], ...FROM.app() }];
    const { won, lost } = await race(Array.from({ length: 50 }, () => seats.claim(wanted, request)));
    expect(lost).toEqual([]);
    const ids = won.map((claims) => claims.map(({ id }) => id));
    expect(ids).toEqual(Array(50).fill(ids[0]));
    const { claims, trace } = await seats.saved(departureId);
    expect([claims.length, trace.length]).toEqual([2, 2]);
  });

  test('INV-11 the same key for something else is refused and changes nothing', async () => {
    const departureId = await seats.departure();
    const [request, wanted] = [key(), { departureId, seats: ['1'], ...FROM.app() }];
    const claims = await seats.claim(wanted, request);
    const before = await seats.saved(departureId);
    for (const other of [
      { ...wanted, seats: ['2'] },
      { ...wanted, seats: ['1', '2'] },
      { ...wanted, holder: customer() },
      { ...wanted, ...FROM.counter() },
    ]) {
      await expect(seats.claim(other, request)).rejects.toMatchObject(REUSED);
    }
    await expect(seats.release(claims, undefined, request)).rejects.toMatchObject(REUSED);
    expect(await seats.saved(departureId)).toEqual(before);
  });

  test('INV-11 the same key for two seats at the same moment takes one of them', async () => {
    for (let round = 0; round < 20; round++) {
      const departureId = await seats.departure();
      const [request, person] = [key(), FROM.app()];
      const { won, lost } = await race(
        ['1', '2'].map((seat) => seats.claim({ departureId, seats: [seat], ...person }, request)),
      );
      expect(won.length).toBe(1);
      expect(lost.map(({ code }) => code)).toEqual(['idempotency_key_reused']);
      expect((await seats.saved(departureId)).claims.length).toBe(1);
    }
  });

  test('INV-11 a clerk repeats a confirmation whose answer was lost and sees the sold seat', async () => {
    const departureId = await seats.departure();
    const [person, clerk] = [customer(), employee()];
    const wanted = {
      ...({ departureId, seats: ['1'], state: 'awaiting_payment', until: inMinutes(60) } as const),
      ...({ channel: 'app', holder: person, maker: person } as const),
    };
    const first = key();
    const claims = await seats.claim(wanted, first);
    await seats.change(claims, { to: 'payment_submitted', channel: 'app', maker: person });

    const confirmation = key();
    const confirm = () =>
      seats.change(claims, { to: 'sold', channel: 'counter', maker: clerk }, confirmation);
    expect(await confirm()).toMatchObject([{ id: claims[0]?.id, state: 'sold' }]);
    // Also when the retries overtake each other.
    const { won, lost } = await race([confirm(), confirm(), confirm()]);
    expect(lost).toEqual([]);
    for (const answer of won) expect(answer).toMatchObject([{ id: claims[0]?.id, state: 'sold' }]);
    const { trace } = await seats.saved(departureId);
    expect(trace.map(({ to_state }) => to_state)).toEqual(['awaiting_payment', 'payment_submitted', 'sold']);

    // The customer's phone repeats its first request only now.
    expect(await seats.claim(wanted, first)).toMatchObject([
      { id: claims[0]?.id, state: 'sold', isValid: true, until: null },
    ]);
  });

  test('INV-11 a release that arrives twice frees the seat once, and not from its next owner', async () => {
    const departureId = await seats.departure();
    const claims = await seats.claim({ departureId, seats: ['1'], ...FROM.counter() });
    const [request, release] = [key(), { maker: employee(), reason: 'Cancelled by the customer' }];
    await seats.release(claims, release, request);
    const next = await seats.claim({ departureId, seats: ['1'] });
    expect(await seats.release(claims, release, request)).toMatchObject([
      { id: claims[0]?.id, isValid: false, releasedAt: expect.any(Date) },
    ]);
    await expect(seats.claim({ departureId, seats: ['1'] })).rejects.toMatchObject({ code: 'seats_taken' });
    expect(await seats.change(next, FINISH)).toMatchObject([{ state: 'awaiting_payment' }]);
  });

  test('INV-11 a refused claim does not use up its key', async () => {
    const departureId = await seats.departure();
    const claims = await seats.claim({ departureId, seats: ['1'], ...FROM.counter() });
    const [request, wanted] = [key(), { departureId, seats: ['1'], ...FROM.app() }];
    // Even when the feature catches the refusal and saves the rest of its transaction.
    await seats.post(async (trx) => {
      const segments = { first: 1, last: 1 };
      await expect(claimSeats(trx, request, { ...wanted, segments })).rejects.toMatchObject({
        code: 'seats_taken',
      });
    });
    await seats.release(claims);
    expect(await seats.claim(wanted, request)).toMatchObject([{ seat: '1', isValid: true }]);
  });
});

describe('AC-8: the seat becomes free while somebody waits', () => {
  test('INV-1 a claim that waits for the release gets the seat', async () => {
    const departureId = await seats.departure();
    const sold = await seats.claim({ departureId, seats: ['1'], ...FROM.counter() });
    // The transaction of the waiting customer begins before the release, so its own start is too early.
    let began = () => {};
    const hasBegun = new Promise<void>((done) => {
      began = done;
    });
    let ask = () => {};
    const mayAsk = new Promise<void>((done) => {
      ask = done;
    });
    const waiting = seats.post(async (trx) => {
      began();
      await mayAsk;
      return claimSeats(trx, key(), { departureId, seats: ['1'], segments: WHOLE_LINE, ...FROM.app() });
    });
    waiting.catch(() => {});
    await hasBegun;
    await seats.post(async (trx) => {
      await releaseClaims(trx, key(), {
        ...{ claimIds: sold.map(({ id }) => id), channel: 'counter', maker: employee() },
        reason: 'Cancelled by the customer',
      });
      ask();
      await vi.waitFor(
        async () => {
          const blocked = await seats.query(
            `select from pg_stat_activity where usename = 'nawaina_server' and wait_event_type = 'Lock'`,
          );
          expect(blocked.length).toBe(1);
        },
        { timeout: 10_000 },
      );
    });
    expect(await waiting).toMatchObject([{ seat: '1', state: 'held', isValid: true }]);
  });
});
