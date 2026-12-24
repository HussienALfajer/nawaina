// The seat record (ADR-0002): who has which seat of a departure, and until when. The migration holds what
// must be true whatever this code does; this code says why something is refused.
import { type RawBuilder, sql, type Transaction } from 'kysely';
import { asProblem } from '../database/refusal.ts';
import type { DB } from '../database/schema.generated.ts';
import { ProblemError } from '../http/problem.ts';
import { settingAt } from '../settings/settings.ts';

export type ClaimState = 'held' | 'awaiting_payment' | 'payment_submitted' | 'sold' | 'blocked' | 'allotted';
export type Channel = 'app' | 'counter' | 'phone' | 'device';
/** Whose seat it is. */
export type Holder = { type: 'customer' | 'office' | 'device'; id: string };
/** Who did it. */
export type Maker = { type: 'customer' | 'employee' | 'device'; id: string } | { type: 'system' };
/** Both included: Aleppo to Homs is 1 to 1, the whole line over Homs to Damascus 1 to 2 (COACH-14). */
export type Segments = { first: number; last: number };

/** The key of the request: made once per intention and reused for every retry (ADR-0005 point 3). */
export type Request = { key: string };

export type NewClaim = {
  departureId: string;
  /** The numbers on the real map of this coach (COACH-7). All of them are taken, or none (COACH-6). */
  seats: readonly string[];
  segments: Segments;
  state: ClaimState;
  /** The deadline of `awaiting_payment` or the last moment of `blocked`. A hold gets its end from the setting. */
  until?: Date;
  channel: Channel;
  holder: Holder;
  maker: Maker;
  /** Required for `blocked`. */
  reason?: string;
};
export type Change = {
  claimIds: readonly string[];
  to: ClaimState;
  /** The deadline, when the new state is `awaiting_payment`. */
  until?: Date;
  channel: Channel;
  maker: Maker;
  reason?: string;
};
export type Release = {
  claimIds: readonly string[];
  channel: Channel;
  maker: Maker;
  /** Required when an employee releases. */
  reason?: string;
};

export type SeatClaim = {
  id: string;
  departureId: string;
  seat: string;
  segments: Segments;
  /** A released claim keeps its last state. */
  state: ClaimState;
  channel: Channel;
  holder: Holder;
  /** When the seat is free again, or was. Null while only a person can end the claim. */
  until: Date | null;
  releasedAt: Date | null;
  /** Whether the seat is taken by this claim now, by the clock of the database (COACH-2). */
  isValid: boolean;
};

/** Somebody else has some of the seats. `seats` names them. */
export class SeatsTakenError extends ProblemError {
  readonly seats: string[];

  constructor(seats: string[]) {
    super(409, 'seats_taken', `Already taken: ${seats.join(', ')}`);
    this.seats = seats;
  }
}

type SeatState = ClaimState | 'available';
/** The table of docs/domain/coach.md. Anything else is an error. */
const TRANSITIONS: Record<SeatState, readonly SeatState[]> = {
  available: ['held', 'awaiting_payment', 'sold', 'blocked', 'allotted'],
  held: ['awaiting_payment', 'available'],
  awaiting_payment: ['payment_submitted', 'sold', 'available'],
  payment_submitted: ['sold', 'available'],
  sold: ['available'],
  blocked: ['available'],
  allotted: ['sold', 'available'],
};

/**
 * A moment as PostgreSQL writes it. A `Date` would cut off its microseconds, and could then lie before the
 * release that happened in the same millisecond.
 */
type Moment = string;

/** The one definition of "taken": this claim has the seat at that moment. No claim starts later than now. */
const isValidAt = (now: RawBuilder<unknown>) => sql<boolean>`valid && tstzrange(${now}, null)`;

const invalid = (title: string) => new ProblemError(400, 'validation_failed', title);
const notPossible = (title: string) => new ProblemError(409, 'transition_refused', title);
const keyReused = () =>
  new ProblemError(409, 'idempotency_key_reused', 'This key was used for another request');

/*
 * Each of these is one request inside the caller's transaction. It takes all its seats or none (COACH-6)
 * and returns its claims; a repeated request returns them as they are now, even if they changed since.
 *
 * All go through the same steps: lock the seats, look for the key, read the clock, check, save. The
 * order matters. Only behind the locks is everything visible that the request before this one did, and
 * the key is saved last, so that a refused request leaves nothing when the caller goes on.
 *
 * One request never waits for another in a circle, because all lock their seats in the same order. A
 * transaction with several requests can. PostgreSQL then ends one of the two with 40P01, nothing of it
 * is saved, and the same request may be sent again.
 */

/** Takes seats that are free now. If some are not, `SeatsTakenError` names them. */
export async function claimSeats(
  trx: Transaction<DB>,
  { key }: Request,
  { departureId, seats, segments, state, until, channel, holder, maker, reason }: NewClaim,
): Promise<SeatClaim[]> {
  return refusing(async () => {
    const asked = {
      ...{ action: 'claim', departureId, seats: [...seats].sort(), segments, state },
      ...{ until, channel, holder, maker, reason },
    };
    const { rows: onMap } = await sql<{ seat: string }>`
      select seat from departure_seats where departure_id = ${departureId} and seat = any (${seats})
      order by seat for update`.execute(trx);
    const first = await earlierAnswer(trx, key, asked);
    if (first) return first;

    if (seats.length === 0) throw invalid('A claim needs at least one seat');
    if (onMap.length !== seats.length)
      throw invalid('A seat is named twice or is not on the map of this departure');
    await mustHaveSegments(trx, departureId, segments);
    if (!TRANSITIONS.available.includes(state)) throw notPossible(`A free seat cannot become ${state}`);
    if (state === 'held' && until) throw invalid('The length of a hold comes from the setting');
    const { now, isOver } = await clock(trx, until);
    if (isOver) throw invalid('The end lies in the past');
    const between = sql`int4range(${segments.first}, ${segments.last}, '[]')`;
    const { rows: taken } = await sql<{ seat: string }>`
      select distinct seat from seat_claims
      where departure_id = ${departureId} and seat = any (${seats}) and segments && ${between}
        and ${isValidAt(sql`${now}::timestamptz`)}`.execute(trx);
    if (taken.length > 0) {
      const names = new Set(taken.map(({ seat }) => seat));
      throw new SeatsTakenError(seats.filter((seat) => names.has(seat)));
    }

    const end =
      state === 'held'
        ? sql`${now}::timestamptz + make_interval(mins => ${await settingAt(trx, 'seatHoldMinutes')})`
        : sql`${until ?? null}::timestamptz`;
    await saveRequest(trx, key, asked);
    await sql`
      insert into seat_claims
        (departure_id, seat, segments, state, channel, holder_type, holder_id, valid, request_key)
      select ${departureId}, seat, ${between}, ${state}, ${channel}, ${holder.type}, ${holder.id},
        tstzrange(${now}::timestamptz, ${end}), ${key}
      from unnest(${seats}::text[]) as seat`.execute(trx);
    await trace(trx, key, sql`request_key = ${key}`, sql`'available'`, state, { channel, maker, reason });
    return claimsOf(trx, key);
  });
}

/** Moves claims to another state of the table, for example a declared payment to `sold`. */
export async function changeClaims(
  trx: Transaction<DB>,
  request: Request,
  change: Change,
): Promise<SeatClaim[]> {
  return move(trx, request, change);
}

/** Frees the seats at once. */
export async function releaseClaims(
  trx: Transaction<DB>,
  request: Request,
  release: Release,
): Promise<SeatClaim[]> {
  return move(trx, request, { ...release, to: 'available' });
}

async function move(
  trx: Transaction<DB>,
  { key }: Request,
  { claimIds, to, until, channel, maker, reason }: Omit<Change, 'to'> & { to: SeatState },
): Promise<SeatClaim[]> {
  return refusing(async () => {
    const asked = {
      ...{ action: to === 'available' ? 'release' : 'change', claimIds: [...claimIds].sort(), to },
      ...{ until, channel, maker, reason },
    };
    const these = sql`id = any (${claimIds}::uuid[])`;
    // A claim never changes its seat, so this finds the right rows before they are locked.
    await sql`
      select from departure_seats
      where (departure_id, seat) in (select departure_id, seat from seat_claims where ${these})
      order by departure_id, seat for update`.execute(trx);
    const first = await earlierAnswer(trx, key, asked);
    if (first) return first;

    const { now, isOver } = await clock(trx, until);
    const { rows: claims } = await sql<{
      state: ClaimState;
      holder_type: Holder['type'];
      holder_id: string;
      released: boolean;
      is_valid: boolean;
    }>`
      select state, holder_type, holder_id, released_at is not null as released, ${isValidAt(sql`${now}::timestamptz`)} as is_valid
      from seat_claims where ${these}`.execute(trx);
    if (claims.length === 0 || claims.length !== claimIds.length) {
      throw invalid('A claim is named twice or does not exist');
    }
    for (const { state, holder_type, holder_id, released, is_valid } of claims) {
      if (released) throw notPossible('This claim was released');
      if (!is_valid) throw new ProblemError(409, 'claim_expired', 'The time of this claim is over');
      if (!TRANSITIONS[state].includes(to)) throw notPossible(`${state} cannot become ${to}`);
      // COACH-3: once a payment is declared, only a clerk confirms or rejects it.
      if (state === 'payment_submitted' && maker.type !== 'employee') {
        throw notPossible('Only a clerk decides about a declared payment');
      }
      // COACH-20: the device may have sold it already without a connection.
      const isHolder = maker.type === holder_type && maker.id === holder_id;
      if (state === 'allotted' && !isHolder && !(to === 'available' && maker.type === 'employee')) {
        throw notPossible('This seat is allotted to a device');
      }
    }
    // After the claims: who comes too late hears that, and not that the deadline is wrong.
    if (isOver) throw invalid('The end lies in the past');

    await saveRequest(trx, key, asked);
    await trace(trx, key, these, sql`state`, to, { channel, maker, reason });
    if (to === 'available') {
      await sql`
        update seat_claims set released_at = ${now}::timestamptz,
          valid = tstzrange(lower(valid), ${now}::timestamptz)
        where ${these}`.execute(trx);
    } else {
      await sql`
        update seat_claims set state = ${to}, valid = tstzrange(lower(valid), ${until ?? null}::timestamptz)
        where ${these}`.execute(trx);
    }
    return claimsOf(trx, key);
  });
}

async function refusing<T>(work: () => Promise<T>): Promise<T> {
  try {
    return await work();
  } catch (error) {
    throw asProblem(error);
  }
}

/**
 * Read after the locks. `now()` is the start of the transaction, which can lie before the release of the
 * claim that made us wait. Also says whether the end that the caller wants has passed already.
 */
async function clock(
  trx: Transaction<DB>,
  until: Date | undefined,
): Promise<{ now: Moment; isOver: boolean | null }> {
  type Row = { now: Moment; isOver: boolean | null };
  const { rows } = await sql<Row>`
    select now::text, ${until ?? null}::timestamptz <= now as "isOver"
    from clock_timestamp() as now`.execute(trx);
  return (rows as [Row])[0];
}

async function mustHaveSegments(
  trx: Transaction<DB>,
  departureId: string,
  { first, last }: Segments,
): Promise<void> {
  const departure = await trx
    .selectFrom('departures')
    .select('segment_count')
    .where('id', '=', departureId)
    .executeTakeFirstOrThrow();
  const areWhole = Number.isInteger(first) && Number.isInteger(last);
  if (!areWhole || first < 1 || last < first || last > departure.segment_count) {
    throw invalid('This departure does not have these segments');
  }
}

/** The claims of the first request with this key. Nothing, when it was not used yet. */
async function earlierAnswer(
  trx: Transaction<DB>,
  key: string,
  asked: object,
): Promise<SeatClaim[] | undefined> {
  const { rows } = await sql<{ is_same: boolean }>`
    select asked = ${JSON.stringify(asked)}::jsonb as is_same from seat_requests where key = ${key}`.execute(
    trx,
  );
  const [first] = rows;
  if (!first) return undefined;
  if (!first.is_same) throw keyReused();
  return claimsOf(trx, key);
}

/**
 * The same request would have waited for the same seats and been found by `earlierAnswer`. So a key that is
 * taken only now was used at this moment for something else.
 */
async function saveRequest(trx: Transaction<DB>, key: string, asked: object): Promise<void> {
  const { rows } = await sql`
    insert into seat_requests (key, asked) values (${key}, ${JSON.stringify(asked)}::jsonb)
    on conflict do nothing returning key`.execute(trx);
  if (rows.length === 0) throw keyReused();
}

/** One line for each of these claims (INV-9). */
async function trace(
  trx: Transaction<DB>,
  key: string,
  these: RawBuilder<unknown>,
  from: RawBuilder<unknown>,
  to: SeatState,
  { channel, maker, reason }: { channel: Channel; maker: Maker; reason?: string },
): Promise<void> {
  await sql`
    insert into seat_claim_changes
      (claim_id, request_key, from_state, to_state, maker_type, maker_id, channel, reason)
    select id, ${key}, ${from}, ${to}, ${maker.type}, ${maker.type === 'system' ? null : maker.id}::uuid,
      ${channel}, ${reason ?? null}
    from seat_claims where ${these} order by departure_id, seat`.execute(trx);
}

/** The claims that a request made or changed, as they are now. */
async function claimsOf(trx: Transaction<DB>, key: string): Promise<SeatClaim[]> {
  const { rows } = await sql<{
    id: string;
    departure_id: string;
    seat: string;
    first: number;
    last: number;
    state: ClaimState;
    channel: Channel;
    holder_type: Holder['type'];
    holder_id: string;
    until: Date | null;
    released_at: Date | null;
    is_valid: boolean;
  }>`
    select c.id, c.departure_id, c.seat, lower(c.segments) as first, upper(c.segments) - 1 as last, c.state,
      c.channel, c.holder_type, c.holder_id, coalesce(c.released_at, upper(c.valid)) as until, c.released_at,
      ${isValidAt(sql`clock_timestamp()`)} as is_valid
    from seat_claims c
    where c.id in (select claim_id from seat_claim_changes where request_key = ${key})
    order by c.departure_id, c.seat`.execute(trx);
  return rows.map((row) => ({
    id: row.id,
    departureId: row.departure_id,
    seat: row.seat,
    segments: { first: row.first, last: row.last },
    state: row.state,
    channel: row.channel,
    holder: { type: row.holder_type, id: row.holder_id },
    until: row.until,
    releasedAt: row.released_at,
    isValid: row.is_valid,
  }));
}
