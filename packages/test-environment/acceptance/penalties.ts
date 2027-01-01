// S-028: what the acceptance tests of the server and of the panel share: rides that were cancelled late or where nobody
// came, a car that comes nearer or does not, and a team that decides about a penalty. Amounts are minor units: 50_00 is
// 50 SYP.
import type { TestEnvironment } from '../src/index.ts';
import { office } from './captains.ts';
import { ratesAre } from './commission.ts';
import { ask } from './phones.ts';
import {
  accept,
  act,
  type Captain,
  type Customer,
  good,
  HERE,
  type Json,
  letTimePass,
  orderNow,
  type Point,
  rideOf,
  ring,
  sendPosition,
  setAtWork,
  THERE,
  workOf,
  works,
} from './rides.ts';
import type { Staff } from './staff.ts';

type Phone = { token: string };
type Asks = Pick<Staff, 'cookie'>;
export type Two = { captain: Captain; customer: Customer };
const MINUTE = 60;

/** What a customer reads about cancelling, from the acceptance to the start. Null when it cannot be cancelled. */
export type Cancelling = {
  /** At this moment. */
  costs: number;
  /** Why it is free. Null when it costs something. */
  why: 'just_accepted' | 'late' | 'not_nearer' | null;
  /** What it costs when none of these is true. */
  penalty: number;
  freeUntil: string;
  /** From when it is free because the car has still not come. Null once it came. */
  lateFrom: string | null;
};
/** Both phones read the same. */
export type Waiting = {
  /** When we heard that the car was there. Null when this wait costs nothing. */
  since: string | null;
  freeUntil: string | null;
  /** At this moment, and for good after the start. */
  amount: number;
  /** The highest it can become. */
  most: number;
};
/** The cash in its parts. */
export type Cash = { price: number; waiting: number; discount: number; penalties: number; due: number };
export type PenaltyState = 'open' | 'objected' | 'paid' | 'waived' | 'lapsed';
/** As the phone of either side reads it. */
export type Penalty = Json & {
  id: string;
  why: 'cancelled' | 'no_show';
  amount: number;
  state: PenaltyState;
  /** A ride that is on collects it. */
  isCollecting: boolean;
  /** Why it was waived, as it was written. */
  reason: string | null;
  ride: Json & { id: string; number: string };
  objection:
    | (Json & {
        /** «T-31». */
        number: string;
        answerBy: string;
        isLate: boolean;
        /** For whoever wrote them alone. */
        words: string | null;
        decision: 'kept' | 'waived' | null;
        reason: string | null;
        asked: { until: string; isAnswered: boolean; isOver: boolean; answer: string | null } | null;
      })
    | null;
};
/** How a ride ended that a captain had accepted and nobody drove. */
export type Ending = {
  /** Why nobody owes anything. Null with a penalty. */
  why: 'just_accepted' | 'late' | 'not_nearer' | 'unheard' | 'place' | null;
  /** The team pressed for the customer. */
  byTeam: boolean;
  penalty: Penalty | null;
};
export type PenaltyRide = Json & {
  id: string;
  state: string;
  price: number;
  cancelling?: Cancelling | null;
  waiting: Waiting | null;
  cash: Cash;
  ending: Ending | null;
};

/** A ride for `price` and a penalty of 50, or of `opening`. Every way costs the same. */
export const costsAre = (nawaina: TestEnvironment, owner: Staff, price: number, opening = 50_00) =>
  ratesAre(nawaina, owner, { opening, kmInside: 0, kmOutside: 0, minute: 0, minimum: price });

export const rideFor = async (nawaina: TestEnvironment, customer: Customer, id: unknown) =>
  good(await rideOf(nawaina, customer, id)) as PenaltyRide;
/** The present ride on the phone of its captain, or the last one. */
export const rideAt = async (nawaina: TestEnvironment, captain: Captain) =>
  good(await workOf(nawaina, captain)).ride as PenaltyRide;

/** What the phone sends, which shows an amount beside the button. */
export const cancelShown = (
  nawaina: TestEnvironment,
  { token }: Phone,
  rideId: unknown,
  shownPenalty?: number,
  key?: string,
) =>
  ask(nawaina, 'POST', `rides/${rideId}/cancel`, {
    ...{ token, body: shownPenalty === undefined ? {} : { shownPenalty } },
    ...(key && { key }),
  });

/** As the bird flies, in metres, as the database measures it. */
export async function metresBetween(nawaina: TestEnvironment, one: Point, other: Point): Promise<number> {
  const [row] = await nawaina.query<{ metres: number }>(
    `select st_distance(st_setsrid(st_makepoint($1, $2), 4326)::geography,
       st_setsrid(st_makepoint($3, $4), 4326)::geography)::float8 as metres`,
    [one.longitude, one.latitude, other.longitude, other.latitude],
  );
  return row?.metres ?? Number.NaN;
}
/** On the straight line from `from` to `to`, this many metres closer to it. */
export async function closer(nawaina: TestEnvironment, from: Point, to: Point, metres: number) {
  const share = metres / (await metresBetween(nawaina, from, to));
  return {
    longitude: from.longitude + (to.longitude - from.longitude) * share,
    latitude: from.latitude + (to.latitude - from.latitude) * share,
  };
}

/** Accepted by a captain who stands at `from`, and not heard of since. */
export async function acceptedFrom(
  nawaina: TestEnvironment,
  { captain, customer }: Two,
  from: Point = HERE,
): Promise<string> {
  await works(nawaina, captain, from);
  const { id } = await orderNow(nawaina, customer, { vehicleType: captain.vehicleType });
  good(await accept(nawaina, captain, (await ring(nawaina, captain)).id));
  return id;
}
/** How many seconds the offer promised until the car comes. */
export async function promisedSeconds(nawaina: TestEnvironment, rideId: string): Promise<number> {
  const [row] = await nawaina.query<{ seconds: number }>(
    `select seconds from ride_offers where ride_id = $1 and answer = 'accepted' order by search desc limit 1`,
    [rideId],
  );
  return row?.seconds ?? Number.NaN;
}

/**
 * Moves the ride until so many seconds have passed since a step of it, and looks at it then. Again when this computer
 * needed more than half a second between the two.
 */
export async function lookAfter<Seen extends Json>(
  nawaina: TestEnvironment,
  rideId: string,
  step: 'accepted' | 'arrived',
  seconds: number,
  look: () => Promise<Seen>,
): Promise<Seen> {
  for (let attempt = 1; ; attempt += 1) {
    const [row] = await nawaina.query<{ passed: number }>(
      `select extract(epoch from clock_timestamp() - received_at)::float8 as passed
       from ride_events where ride_id = $1 and to_state = $2 order by id desc limit 1`,
      [rideId, step],
    );
    const begun = Date.now();
    await letTimePass(nawaina, rideId, seconds - (row?.passed ?? 0));
    const seen = await look();
    if (Date.now() - begun < 500) return seen;
    if (attempt === 20) throw new Error('This computer is too slow to look at one second');
  }
}

/** Cancelled three minutes after the acceptance with the car at the door: a penalty for the captain. */
export async function cancelledLate(nawaina: TestEnvironment, two: Two): Promise<Penalty> {
  const id = await acceptedFrom(nawaina, two);
  good(await sendPosition(nawaina, two.captain, HERE));
  await letTimePass(nawaina, id, 3 * MINUTE);
  good(await cancelShown(nawaina, two.customer, id, 1_000_00));
  good(await setAtWork(nawaina, two.captain, false));
  return penaltyOf(nawaina, two.customer, id);
}
/** Arrived, waited for six minutes, and left. */
export async function didNotCome(nawaina: TestEnvironment, two: Two): Promise<Penalty> {
  const id = await acceptedFrom(nawaina, two);
  good(await act(nawaina, two.captain, id, 'arrive'));
  await letTimePass(nawaina, id, 6 * MINUTE);
  good(await act(nawaina, two.captain, id, 'no-show'));
  good(await setAtWork(nawaina, two.captain, false));
  return penaltyOf(nawaina, two.customer, id);
}
/** To the start, after waiting so many minutes at the door. Nobody has paid yet. */
export async function startedAfter(nawaina: TestEnvironment, two: Two, minutes = 0): Promise<string> {
  const id = await acceptedFrom(nawaina, two);
  good(await act(nawaina, two.captain, id, 'arrive'));
  if (minutes > 0) await letTimePass(nawaina, id, minutes * MINUTE + 1);
  const { code } = good(await rideOf(nawaina, two.customer, id));
  good(await act(nawaina, two.captain, id, 'start', { code }));
  return id;
}
/** A whole ride, for which the captain got `received`, or what was due. */
export async function driven(
  nawaina: TestEnvironment,
  two: Two,
  { received, minutes = 0 }: { received?: number; minutes?: number } = {},
): Promise<PenaltyRide> {
  const id = await startedAfter(nawaina, two, minutes);
  const { cash } = await rideAt(nawaina, two.captain);
  good(await act(nawaina, two.captain, id, 'finish', { place: THERE, received: received ?? cash.due }));
  good(await setAtWork(nawaina, two.captain, false));
  return rideFor(nawaina, two.customer, id);
}

async function penaltyOf(nawaina: TestEnvironment, customer: Customer, rideId: string): Promise<Penalty> {
  const { ending } = await rideFor(nawaina, customer, rideId);
  if (!ending?.penalty) throw new Error(`There is no penalty: ${JSON.stringify(ending)}`);
  return ending.penalty;
}

/** «تعويضات عليك». */
export type Owed = {
  /** What the next order collects. */
  owed: number;
  /** «تكلّم معنا أولًا»: no order before that. */
  mustTalk: boolean;
  penalties: Penalty[];
};
export const owedBy = async (nawaina: TestEnvironment, { token }: Phone) =>
  good(await ask(nawaina, 'GET', 'me/penalties', { token })) as Owed;
/** What a captain reads about the ones that are theirs, with everything else the app shows. */
export const penaltiesAt = async (nawaina: TestEnvironment, { token }: Phone) =>
  good(await ask(nawaina, 'GET', 'captain/work', { token })).penalties as Penalty[];

export const object = (
  nawaina: TestEnvironment,
  { token }: Phone,
  id: string,
  words = 'كنت في المكان ولم أجده',
  key?: string,
) => ask(nawaina, 'POST', `penalties/${id}/objection`, { token, body: { words }, ...(key && { key }) });
export const answerPenalty = (nawaina: TestEnvironment, { token }: Phone, id: string, words: string) =>
  ask(nawaina, 'POST', `penalties/${id}/answer`, { token, body: { words } });

// What the team does ----------------------------------------------------------------------------------------

export type ObjectionRow = Json & {
  /** Of the penalty. */
  id: string;
  number: string;
  amount: number;
  state: 'open' | 'closed';
  isLate: boolean;
};
export const objectionsAt = async (nawaina: TestEnvironment, staff: Asks) =>
  good(await office(nawaina, staff, 'GET', 'complaints')).objections as ObjectionRow[];
export const objectionAt = async (nawaina: TestEnvironment, staff: Asks, id: string) =>
  good(await office(nawaina, staff, 'GET', `penalties/${id}`));
export const askCaptain = (nawaina: TestEnvironment, staff: Asks, id: string) =>
  office(nawaina, staff, 'POST', `penalties/${id}/ask`, {});
export const decidePenalty = (
  nawaina: TestEnvironment,
  staff: Asks,
  id: string,
  decision: 'keep' | 'waive',
  reason: string,
  key?: string,
) => office(nawaina, staff, 'POST', `penalties/${id}/decision`, { decision, reason }, key);
export const waive = (
  nawaina: TestEnvironment,
  staff: Asks,
  { id }: { id: string },
  penaltyId: string,
  reason = 'أول مرة، واعتذر',
) => office(nawaina, staff, 'POST', `customers/${id}/penalties/${penaltyId}/waive`, { reason });
/** «اسمح برحلة واحدة» and «تراجع». */
export const allow = (
  nawaina: TestEnvironment,
  staff: Asks,
  { id }: { id: string },
  reason = 'وافق أن يدفع كل ما عليه',
) => office(nawaina, staff, 'POST', `customers/${id}/allowance`, { reason });
export const disallow = (nawaina: TestEnvironment, staff: Asks, { id }: { id: string }) =>
  office(nawaina, staff, 'POST', `customers/${id}/allowance/end`, {});
/** «ألغِ عن الزبون». */
export const cancelFor = (
  nawaina: TestEnvironment,
  staff: Asks,
  rideId: string,
  { minutesAgo = 0, shownPenalty = 0, reason = 'اتصل وطلب الإلغاء' } = {},
) => office(nawaina, staff, 'POST', `rides/${rideId}/cancel`, { minutesAgo, shownPenalty, reason });

/** Objections were written this much earlier. Reads the columns from the database. */
export async function letObjectionsAge(nawaina: TestEnvironment, hours: number): Promise<void> {
  const columns = await nawaina.query<{ name: string }>(`
    select column_name::text as name from information_schema.columns
    where table_schema = 'public' and table_name = 'penalty_objections' and data_type like 'timestamp%'`);
  const sets = columns.map(({ name }) => `${name} = ${name} - interval '${hours} hours'`).join();
  await nawaina.query(`begin; set local session_replication_role = replica;
    update penalty_objections set ${sets}; commit;`);
}
