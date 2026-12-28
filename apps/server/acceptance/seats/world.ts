// What the acceptance tests of S-005 share: departures with real seat maps, and invented people.
import { randomUUID } from 'node:crypto';
import pg from 'pg';
import { expect } from 'vitest';
import {
  type Change,
  changeClaims,
  claimSeats,
  type Holder,
  type Maker,
  type NewClaim,
  type Release,
  releaseClaims,
  type SeatClaim,
} from '../../src/seats/seats.ts';
import { startWorld } from '../ledger/world.ts';

export { NO_RIGHT, outcomes } from '../ledger/world.ts';

/** PostgreSQL's codes for a broken exclusion constraint and a broken check. */
export const OVERLAPS = '23P01';
export const CHECK_BROKEN = '23514';

export const customer = (id: string = randomUUID()) => ({ type: 'customer', id }) as const;
export const employee = (id: string = randomUUID()) => ({ type: 'employee', id }) as const;
export const device = (id: string = randomUUID()) => ({ type: 'device', id }) as const;
export const office = (id: string = randomUUID()) => ({ type: 'office', id }) as const;
export const SYSTEM = { type: 'system' } as const satisfies Maker;

export const key = () => ({ key: randomUUID() });
export const inMinutes = (minutes: number) => new Date(Date.now() + minutes * 60_000);
export const WHOLE_LINE = { first: 1, last: 1 };

type Wanted = Pick<NewClaim, 'departureId' | 'seats'> & Partial<NewClaim>;
/** What each channel usually asks for. */
export const FROM = {
  app: (): Omit<NewClaim, 'departureId' | 'seats' | 'segments'> => {
    const person = customer();
    return { state: 'held', channel: 'app', holder: person, maker: person };
  },
  counter: () => ({ state: 'sold', channel: 'counter', holder: office(), maker: employee() }) as const,
  phone: () =>
    ({
      state: 'awaiting_payment',
      until: inMinutes(60),
      channel: 'phone',
      holder: customer(),
      maker: employee(),
    }) as const,
  device: () => ({ state: 'allotted', channel: 'device', holder: device(), maker: employee() }) as const,
};

export async function startSeats() {
  const { nawaina, db, post, close } = await startWorld();
  // The owner of the tables, for what no function of the server can do: plant a departure, move time.
  const owner = new pg.Pool({
    connectionString: nawaina.serverDatabaseUrl.replace('nawaina_server', 'nawaina_owner'),
    max: 8,
  });
  owner.on('error', () => {});
  const query = async <Row extends pg.QueryResultRow>(text: string, values?: unknown[]) =>
    (await owner.query<Row>(text, values)).rows;

  return {
    nawaina,
    db,
    post,
    query,
    /** A departure with this many segments and exactly these seats on its map. */
    async departure({ segments = 1, seats = ['1', '2', '3'] } = {}): Promise<string> {
      const [row] = await query<{ id: string }>(
        `with departure as (insert into departures (segment_count) values ($1) returning id),
           map as (insert into departure_seats (departure_id, seat)
             select id, unnest($2::text[]) from departure)
         select id from departure`,
        [segments, seats],
      );
      return row?.id as string;
    },
    claim: (wanted: Wanted, request = key()) =>
      post((trx) => claimSeats(trx, request, { segments: WHOLE_LINE, ...FROM.app(), ...wanted })),
    change: (claims: SeatClaim[], change: Omit<Change, 'claimIds'>, request = key()) =>
      post((trx) => changeClaims(trx, request, { claimIds: claims.map(({ id }) => id), ...change })),
    release: (
      claims: SeatClaim[],
      release: Partial<Release> = { maker: employee(), reason: 'Cancelled by the customer' },
      request = key(),
    ) =>
      post((trx) =>
        releaseClaims(trx, request, {
          claimIds: claims.map(({ id }) => id),
          channel: 'counter',
          maker: employee(),
          ...release,
        }),
      ),
    /** The countdown of these claims ends now. Nothing cleans up. */
    async runOut(claims: SeatClaim[]): Promise<void> {
      const rows = await query(
        `update seat_claims set valid = tstzrange(lower(valid), clock_timestamp())
         where id = any ($1) returning id`,
        [claims.map(({ id }) => id)],
      );
      expect(rows.length).toBe(claims.length);
      // The clock of a virtual machine is set back by some milliseconds now and then. Whatever reads it from
      // here on still finds the end in the past.
      await query('select pg_sleep(0.02)');
    },
    /** Everything about these claims happened that much earlier. */
    async timePasses(claims: SeatClaim[], interval: string): Promise<void> {
      await query(
        `update seat_claims set valid = tstzrange(lower(valid) - $2::interval, upper(valid) - $2::interval)
         where id = any ($1)`,
        [claims.map(({ id }) => id), interval],
      );
    },
    /** All that is saved about a departure: a refused request must leave it as it was. */
    async saved(departureId: string) {
      const claims = await query(
        `select id, seat, segments::text, state, channel, holder_type, holder_id, valid::text, released_at
         from seat_claims where departure_id = $1 order by id`,
        [departureId],
      );
      const trace = await query<{
        from_state: string;
        to_state: string;
        changed_at: Date;
        maker_type: string;
        maker_id: string | null;
        channel: string;
        reason: string | null;
        seat: string;
      }>(
        `select l.from_state, l.to_state, l.changed_at, l.maker_type, l.maker_id, l.channel, l.reason, c.seat
         from seat_claim_changes l join seat_claims c on c.id = l.claim_id
         where c.departure_id = $1 order by l.number`,
        [departureId],
      );
      const [requests] = await query<{ count: number }>('select count(*)::int as count from seat_requests');
      return { claims, trace, requests: requests?.count };
    },
    /** Counted past our code and without the constraint: no seat has two owners at this moment. */
    async expectOneOwnerEach(): Promise<void> {
      const twice = await query(
        `select a.id, b.id as other from seat_claims a join seat_claims b
           on a.id < b.id and a.departure_id = b.departure_id and a.seat = b.seat and a.segments && b.segments
         where a.valid @> clock_timestamp() and b.valid @> clock_timestamp()`,
      );
      expect(twice).toEqual([]);
    },
    async close(): Promise<void> {
      await owner.end();
      await close();
    },
  };
}
export type Seats = Awaited<ReturnType<typeof startSeats>>;

/** How each of many simultaneous claims ended: the claims, or which seats were taken. */
export async function race(requests: Promise<SeatClaim[]>[]) {
  const settled = await Promise.allSettled(requests);
  return {
    won: settled.flatMap((one) => (one.status === 'fulfilled' ? [one.value] : [])),
    lost: settled.flatMap((one) =>
      one.status === 'rejected' ? [{ code: one.reason?.code, seats: one.reason?.seats }] : [],
    ),
  };
}

/** A claim as code would write it that knows none of our checks and takes no lock. */
export type RawClaim = {
  departureId: string;
  seat?: string;
  segments?: string;
  state?: string;
  /** Written into the statement as it is. */
  valid?: string;
  holder?: Holder;
};
export async function insertPastOurCode(
  client: pg.ClientBase,
  { departureId, seat = '1', segments = '[1,2)', state = 'sold', valid, holder = customer() }: RawClaim,
): Promise<string> {
  const request = randomUUID();
  await client.query(`insert into seat_requests (key, asked) values ($1, '{}')`, [request]);
  const { rows } = await client.query(
    `insert into seat_claims
       (departure_id, seat, segments, state, channel, holder_type, holder_id, valid, request_key)
     values ($1, $2, $3, $4, 'counter', $5, $6, ${valid ?? 'tstzrange(clock_timestamp(), null)'}, $7)
     returning id`,
    [departureId, seat, segments, state, holder.type, holder.id, request],
  );
  return rows[0].id;
}
