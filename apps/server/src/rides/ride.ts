// What every step of a ride shares: the locks in one order (the ride, its offers, the captains), the one
// place that changes the state, and the lines about it.
import {
  type Kysely,
  type RawBuilder,
  type Selectable,
  sql,
  type Transaction,
  type UpdateObject,
} from 'kysely';
import type { DB, Rides } from '../database/schema.generated.ts';
import { ProblemError } from '../http/problem.ts';
import type { Point } from '../routes/routes.ts';
import { numbersNow } from '../settings/settings.ts';

export const STATES = [
  ...(['searching', 'accepted', 'arrived', 'in_progress'] as const),
  ...(['completed', 'no_car', 'no_show', 'cancelled'] as const),
] as const;
export type State = (typeof STATES)[number];
export type By = 'customer' | 'captain' | 'system';
/** With a captain on the way or on the ride. */
export const DRIVEN = ['accepted', 'arrived', 'in_progress'] as const satisfies State[];
export const hasEnded = (state: string) => !['searching', ...DRIVEN].includes(state);

export type Trx = Transaction<DB>;
export type Ride = Omit<Selectable<Rides>, 'state'> & { state: State };

/** The same for a ride that does not exist and for one of somebody else (AC-18). */
export const notFound = () => new ProblemError(404, 'not_found', 'There is no such ride');
export const refused = (title: string) => new ProblemError(409, 'transition_refused', title);

export const pointIn = ({ longitude, latitude }: Point) =>
  sql<string>`st_setsrid(st_makepoint(${longitude}, ${latitude}), 4326)::geography`;
/** A place as JSON, with every digit that was saved. */
export const placeOf = (column: string | RawBuilder<unknown>) => {
  const place = typeof column === 'string' ? sql.ref(column) : column;
  return sql<Point | null>`case when ${place} is not null then json_build_object(
    'longitude', st_x(${place}::geometry), 'latitude', st_y(${place}::geometry)) end`;
};

/** RIDE-43: inside Azaz, or between it and Aleppo. A ride keeps its kind. */
export const WAYS = ['azaz', 'to_aleppo', 'from_aleppo'] as const;
export type WayKind = (typeof WAYS)[number];
export const wayKindOf = (kind: string, fromAleppo: boolean): WayKind =>
  kind === 'aleppo' ? (fromAleppo ? 'from_aleppo' : 'to_aleppo') : 'azaz';
/** Of the ride in `r`. */
export const WAY_OF_RIDE = sql<WayKind>`(
  select case when o.kind <> 'aleppo' then 'azaz' when o.from_aleppo then 'from_aleppo' else 'to_aleppo' end
  from ride_quotes o where o.id = r.quote_id)`;
/** How far, how long and how many seconds a captain is asked on this ride (RIDE-10 to RIDE-13, D-096). */
export async function searchNumbers(db: Kysely<DB>, way: WayKind) {
  const all = await numbersNow(
    db,
    ...(['pickupMaxMetres', 'offerSeconds', 'searchSeconds'] as const),
    ...(['aleppoPickupMaxMetres', 'aleppoOfferSeconds', 'aleppoSearchSeconds'] as const),
  );
  return way === 'azaz'
    ? {
        pickupMaxMetres: all.pickupMaxMetres,
        offerSeconds: all.offerSeconds,
        searchSeconds: all.searchSeconds,
      }
    : {
        ...{ pickupMaxMetres: all.aleppoPickupMaxMetres, offerSeconds: all.aleppoOfferSeconds },
        searchSeconds: all.aleppoSearchSeconds,
      };
}
export async function wayOfRide(db: Kysely<DB>, rideId: string): Promise<WayKind> {
  const row = await db
    .selectFrom('rides as r')
    .select(WAY_OF_RIDE.as('way'))
    .where('r.id', '=', rideId)
    .executeTakeFirst();
  return row?.way ?? 'azaz';
}

/** Every time comes from here, so that it does not matter which server a request reached. */
export async function clockOf(db: Kysely<DB>): Promise<Date> {
  const { rows } = await sql<{ now: Date }>`select clock_timestamp() as now`.execute(db);
  return (rows[0] as { now: Date }).now;
}
export const later = (moment: Date, seconds: number) => new Date(moment.getTime() + seconds * 1_000);

/** First of all locks. Whoever holds it is the only one who changes this ride and its offers. */
export async function lockRide(
  trx: Trx,
  id: string,
  whose?: { customer: string } | { captain: string },
): Promise<Ride> {
  const ride = await trx.selectFrom('rides').selectAll().where('id', '=', id).forUpdate().executeTakeFirst();
  const isTheirs =
    !whose ||
    ('customer' in whose ? ride?.customer_id === whose.customer : ride?.captain_id === whose.captain);
  if (!ride || !isTheirs) throw notFound();
  return ride as Ride;
}

/** Last of all locks, and always in this order, so that two rides never wait for each other's captains. */
export async function lockCaptains(trx: Trx, captains: string[]): Promise<void> {
  if (captains.length === 0) return;
  await trx
    .selectFrom('captain_work')
    .select('captain_id')
    .where('captain_id', 'in', captains)
    .orderBy('captain_id')
    .forUpdate()
    .execute();
}

/** When something happened, and where. */
export type Moment = { happenedAt: Date; place?: Point | null; accuracy?: number | null };
type Line = Partial<Moment> & {
  kind: string;
  by: By;
  captainId?: string | null;
  from?: State | null;
  to?: State;
  details?: Record<string, unknown>;
};

export const writeEvent = (
  trx: Trx,
  rideId: string,
  { kind, by, captainId, from, to, happenedAt, place, accuracy, details }: Line,
) =>
  trx
    .insertInto('ride_events')
    .values({
      ...{ ride_id: rideId, kind, made_by: by, captain_id: captainId ?? null },
      ...{ from_state: from ?? null, to_state: to ?? null },
      ...(happenedAt && { happened_at: happenedAt }),
      ...(place && { place: pointIn(place) }),
      ...{ accuracy: accuracy ?? null, details: JSON.stringify(details ?? {}) },
    })
    .execute();

type Change = Omit<UpdateObject<DB, 'rides', 'rides'>, 'version'>;
/** Changes what a phone sees of a ride. Its version rises, and the database tells the phones. */
export const change = (trx: Trx, rideId: string, set: Change) =>
  trx
    .updateTable('rides')
    .set({ ...set, version: sql`version + 1` })
    .where('id', '=', rideId)
    .execute();

/** The only way from one state to another. The database refuses a step that is not in the table of the spec. */
export async function move(
  trx: Trx,
  ride: Ride,
  to: State,
  { set, ...line }: Omit<Line, 'from' | 'to'> & { happenedAt: Date; set?: Change },
): Promise<void> {
  await change(trx, ride.id, {
    ...{ state: to, state_since: line.happenedAt, next_step_at: null, start_code: null, question: null },
    ...(hasEnded(to) && { ended_by: line.by }),
    ...set,
  });
  await writeEvent(trx, ride.id, { captainId: ride.captain_id, ...line, from: ride.state, to });
}

/** From when on a captain waits for the customer (RIDE-22): the arrival, or when we heard of it. */
export const WAITING_SINCE = (rideId: unknown) => sql<Date>`(
  select case when coalesce((details->>'isTimeBelieved')::boolean, false) then happened_at else received_at end
  from ride_events where ride_id = ${rideId} and kind = 'arrived' order by id desc limit 1)`;
export async function waitingSince(db: Kysely<DB>, rideId: string): Promise<Date> {
  const { rows } = await sql<{ since: Date }>`select ${WAITING_SINCE(rideId)} as since`.execute(db);
  return (rows[0] as { since: Date }).since;
}

/** Something for the staff to look at, once. */
export const withMark = (ride: Pick<Ride, 'marks'>, ...marks: string[]) => [
  ...new Set([...ride.marks, ...marks]),
];

/** The price that counts now, and what the tariff alone says of it: every price after the start holds the waiting. */
export async function priceNow(db: Kysely<DB>, rideId: string) {
  const row = await db
    .selectFrom('ride_prices')
    .select(['id', 'price', 'waiting'])
    .where('ride_id', '=', rideId)
    .orderBy('id', 'desc')
    .limit(1)
    .executeTakeFirstOrThrow();
  const [price, waiting] = [Number(row.price), Number(row.waiting)];
  return { id: row.id, price, waiting, fare: price - waiting };
}

/** Somebody got out on the road to Aleppo, and the customer has not said yet whether they wanted it (D-098). */
export const UNCONFIRMED = 'stop_unconfirmed';

/**
 * Ends the open offers of a ride: all of them, or only those whose time is over. One that had run out
 * already was missed, whatever ended the others. After a few in a row the captain is asked whether they
 * are there (AC-7).
 */
export async function closeOffers(
  trx: Trx,
  rideId: string,
  answer: 'taken' | 'cancelled' | 'missed',
  alsoLock: string[] = [],
): Promise<void> {
  const { missedOffersBeforeAsking, offerGraceSeconds } = await numbersNow(
    trx,
    'missedOffersBeforeAsking',
    'offerGraceSeconds',
  );
  const over = sql<boolean>`ends_at + make_interval(secs => ${offerGraceSeconds}) <= clock_timestamp()`;
  const closed = await trx
    .updateTable('ride_offers')
    .set({
      answer: sql`case when ends_at <= clock_timestamp() then 'missed' else ${answer} end`,
      answered_at: sql`clock_timestamp()`,
    })
    .where('ride_id', '=', rideId)
    .where('answer', 'is', null)
    .$if(answer === 'missed', (query) => query.where(over))
    .returning(['captain_id', 'answer'])
    .execute();
  const missed = closed.filter((offer) => offer.answer === 'missed').map(({ captain_id }) => captain_id);
  await lockCaptains(trx, [...missed, ...alsoLock]);
  if (missed.length === 0) return;
  await trx
    .updateTable('captain_work')
    .set({
      missed: sql`missed + 1`,
      asked_at: sql`case when missed + 1 >= ${missedOffersBeforeAsking}::int
        then coalesce(asked_at, clock_timestamp()) else asked_at end`,
    })
    .where('captain_id', 'in', missed)
    .where('at_work_since', 'is not', null)
    .execute();
}
