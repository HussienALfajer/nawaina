// What the two apps see of a ride. Two shapes on purpose: the one of the captain has no field for the
// start code and none for a phone number, so that nobody can put them there by mistake (AC-8).
import { type Kysely, sql } from 'kysely';
import { z } from 'zod';
import { CallFields, callFor, callOf, callsAreOpen, canCall } from '../calls/shape.ts';
import { CityPlace } from '../city/place.ts';
import {
  Cases,
  Complaint,
  casesFor,
  complaintBy,
  Discount,
  discountOf,
  discountOn,
  helpUntil,
  LostItem,
  lostItemFor,
} from '../complaints/cases.ts';
import type { DB } from '../database/schema.generated.ts';
import { requiredSetting } from '../environment.ts';
import { captainMoneyOf } from '../money/captain-money.ts';
import { CaptainMoney, RideCommission } from '../money/shapes.ts';
import {
  Cancelling,
  Cash,
  cancellingOf,
  cashOf,
  Ending,
  endingOf,
  Owed,
  owedBy,
  ownPenaltiesOf,
  Penalty,
  PenaltyCount,
  penaltiesFor,
  penaltyCountOf,
  promisedOf,
  RideTerms,
  termsOf,
  Waiting,
  waitingOf,
} from '../penalties/shapes.ts';
import { VEHICLE_TYPES } from '../prices/price.ts';
import type { Point, Turn } from '../routes/routes.ts';
import type { Secrets } from '../staff/secrets.ts';
import { Account, accountOf } from './account.ts';
import type { QuoteRow } from './quotes.ts';
import {
  DRIVEN,
  hasEnded,
  notFound,
  placeOf,
  STATES,
  type State,
  UNCONFIRMED,
  WAITING_SINCE,
  WAY_OF_RIDE,
  WAYS,
  wayKindOf,
} from './ride.ts';

export const VehicleType = z.enum(VEHICLE_TYPES);
const Moment = z.iso.datetime();
export const Money = z.int().describe('In minor units.');

/** Read out and printed, so nothing that breaks a line or turns the writing around. */
export const Words = (most: number) =>
  z
    .string()
    .trim()
    .min(1)
    .max(most)
    .regex(/^[^\p{Cc}\p{Cs}\u200e\u200f\u202a-\u202e\u2066-\u2069]*$/u, 'Letters only');
/** The same over several lines, also links and code, because every screen shows it as plain text. Counted as people count. */
export const Paragraph = (most: number) =>
  z
    .string()
    .trim()
    .min(1)
    .max(most * 2)
    .refine((text) => [...text].length <= most, `At most ${most} characters`)
    .refine((text) => /^(?:[^\p{Cc}\p{Cs}]|\n)*$/u.test(text), 'Only what can be read');
const Discounted = {
  discount: Discount.nullish().describe(
    'Null without one. The commission is always that of the whole price.',
  ),
};
/** Older servers send none of it. */
const InCash = {
  cash: Cash.nullish().describe('What is paid, in its parts.'),
  penaltyCount: PenaltyCount.nullish(),
};
/** For a captain alone: nothing leaves their balance for these. */
const OwnPenalties = {
  ownPenalties: Money.nullish().describe('What of the penalties in the cash belongs to this very captain.'),
};
const Promised = { terms: RideTerms.nullish().describe('Null for a price from before there were any.') };
export const NamedPlace = CityPlace.extend({
  name: Words(80).nullish().describe('What the customer chose, when it has a name.'),
}).meta({ id: 'NamedPlace' });
export const RidePlace = CityPlace.extend({ name: z.string().nullable() }).meta({ id: 'RidePlace' });

const Way = {
  way: z
    .enum(WAYS)
    .optional()
    .describe(
      'Inside Azaz, or between Azaz and Aleppo at the published price (RIDE-43). Older servers send none.',
    ),
};

export const Quote = z
  .object({
    id: z.uuid(),
    vehicleType: VehicleType,
    from: RidePlace,
    to: RidePlace,
    ...Way,
    price: Money,
    aleppo: z
      .object({
        point: z.string().describe('The nearest point of the table.'),
        pointPrice: Money,
        furtherMetres: z.int().describe('How much further than the point the door is.'),
        furtherPrice: Money,
      })
      .meta({ id: 'AleppoPrice' })
      .nullish()
      .describe(
        'What the price to Aleppo is made of. A new door is at least what is driven already, and may cost more.',
      ),
    ...Discounted,
    ...InCash,
    ...Promised,
    metres: z.int(),
    minutes: z.int(),
    line: z.array(CityPlace).describe('The way, for the map.'),
    endsAt: Moment.describe('An order with it is refused from then on.'),
  })
  .meta({ id: 'Quote' });
export type Quote = z.infer<typeof Quote>;

const Receipt = z
  .object({ price: Money, received: Money.describe('What the captain entered.'), at: Moment })
  .meta({ id: 'RideReceipt' });
const Stop = z
  .object({
    reason: z.enum(['customer_wants_out', 'car_broken']),
    isDisputed: z.boolean().describe('The customer said «هذا غير صحيح».'),
    isAsked: z
      .boolean()
      .optional()
      .describe('Between Azaz and Aleppo: nobody has said yet whether it is true (D-098).'),
    agreedPrice: Money.optional().describe(
      'What the ride would have cost to its destination, without waiting.',
    ),
  })
  .meta({ id: 'RideStop' });
/** What the customer can say of a captain, and a captain of a customer. The database has the same lists. */
export const CUSTOMER_TAGS = [
  ...(['clean_car', 'calm_driving', 'polite', 'on_time'] as const),
  ...(['late', 'fast_driving', 'dirty_car', 'asked_for_more', 'unkind'] as const),
] as const;
export const CAPTAIN_TAGS = [
  ...(['polite', 'was_ready', 'clear_address'] as const),
  ...(['kept_waiting', 'did_not_pay_all', 'unkind', 'wrong_address'] as const),
] as const;
export const RatingTag = z.enum([...new Set([...CUSTOMER_TAGS, ...CAPTAIN_TAGS])]).meta({ id: 'RatingTag' });
const Stars = z.int().min(1).max(5);
export const GivenRating = z.object({ stars: Stars, tags: z.array(RatingTag) }).meta({ id: 'GivenRating' });
/** Only what this side gave. That the other side rated at all stands in no answer (AC-11 of S-024). */
const Rated = {
  myRating: GivenRating.nullish().describe('What whoever asks gave this ride. Never what they got.'),
  rateUntil: Moment.nullish().describe('Until then it can be rated. Null when it cannot, or was.'),
};
const Average = z
  .number()
  .min(1)
  .max(5)
  .nullish()
  .describe('Of the last ratings, with one decimal. Null while there are too few: «جديد».');
const RideChat = z
  .object({
    id: z.uuid().describe('Changes with the captain.'),
    isOpen: z.boolean(),
    last: z.int().describe('The number of the last message. With a higher one than the phone has, it asks.'),
    unread: z.int().describe('How many of the other side were not read here.'),
    text: z.string().nullable().describe('The last one of these.'),
  })
  .meta({ id: 'RideChat' });
type RideChat = z.infer<typeof RideChat>;
const Both = {
  id: z.uuid(),
  number: z.string().describe('For people, such as N-1041.'),
  version: z.int().describe('Rises with every change. Ignore a ride with a lower one than you have.'),
  state: z.enum(STATES),
  vehicleType: VehicleType,
  ...Way,
  from: RidePlace,
  to: RidePlace,
  note: z.string().nullable(),
  price: Money.describe(
    'Of a ride that is completed, with the waiting once it has started. Changes only with a word of the customer, by that waiting, or downwards.',
  ),
  ...Discounted,
  ...InCash,
  ...Promised,
  promisedAt: Moment.nullish().describe('When the captain said that the car would come. Null without one.'),
  waiting: Waiting.nullish().describe('From the arrival on.'),
  ending: Ending.nullish().describe('When a captain had accepted, and nobody drove.'),
  metres: z.int(),
  minutes: z.int(),
  createdAt: Moment,
  steps: z
    .array(z.object({ state: z.enum(STATES), at: Moment }).meta({ id: 'RideStep' }))
    .describe('Every state of the ride and when it began, the first one first.'),
  endedBy: z.enum(['customer', 'captain', 'system']).nullable(),
  stop: Stop.nullable(),
  receipt: Receipt.nullable().describe('Only of a ride that was completed.'),
  chat: RideChat.nullish().describe('With the present captain, or with the last one after the end.'),
  ...CallFields,
  ...Rated,
};

export const Ride = z
  .object({
    ...Both,
    now: Moment.describe('The clock of the server, for the rings and the minutes.'),
    quoteId: z.uuid().describe('Whose way the ride follows now.'),
    searchEndsAt: Moment.nullable().describe('While a captain is looked for.'),
    cancelling: Cancelling.nullish().describe(
      'From the acceptance to the start. Without it cancelling is free, as long as it is possible.',
    ),
    captain: z
      .object({
        firstName: z.string(),
        lastName: z.string(),
        vehicleType: VehicleType,
        model: z.string(),
        colour: z.string(),
        plate: z.string(),
        hasPhoto: z.boolean(),
        rating: Average,
        position: CityPlace.nullable().describe('While the ride is on.'),
        positionAt: Moment.nullable(),
        minutes: z.int().nullable().describe('Until the pickup point, and then until the destination.'),
        line: z
          .array(CityPlace)
          .nullish()
          .describe(
            'The way to the pickup point while the captain is coming, then the way to the destination. The open connection leaves it out while it is the one it sent before.',
          ),
      })
      .meta({ id: 'RideCaptain' })
      .nullable(),
    code: z.string().nullable().describe('The start code, from the acceptance to the start.'),
    question: z
      .enum(['in_his_car'])
      .nullable()
      .describe('What the customer is asked, also when the ride has ended before the answer.'),
    shareUrl: z.string().nullish().describe('Where the family follows, while the ride is on and shared.'),
  })
  .meta({ id: 'Ride' });
export type Ride = z.infer<typeof Ride>;

const RideTurn = z
  .object({
    at: CityPlace,
    type: z.string(),
    modifier: z.string().nullable(),
    exit: z.int().nullable(),
    street: z.string().nullable(),
    metres: z.int(),
    seconds: z.int(),
  })
  .meta({ id: 'RideTurn', description: 'In the words of OSRM.' });
export const CaptainWay = z
  .object({ metres: z.int(), seconds: z.int(), line: z.array(CityPlace), turns: z.array(RideTurn) })
  .meta({ id: 'CaptainWay' });
export type CaptainWay = z.infer<typeof CaptainWay>;
const RideCustomer = z
  .object({
    firstName: z.string(),
    rides: z.int().describe('How many rides they completed.'),
    rating: Average,
  })
  .meta({ id: 'RideCustomer' });
const Payment = z.enum(['cash']);

const ONCE = 'The open connection leaves it out while it is the one it sent before.';
export const NonPaymentReport = z
  .object({
    state: z
      .enum(['sent', 'accepted', 'refused'])
      .describe('`sent` also while a second person of the team has to say yes.'),
    amount: Money.describe('What the customer paid, as the captain said.'),
    returned: Money.describe('The commission that came back with the yes.'),
    words: z.string().nullable().describe('The answer of the team with a no.'),
  })
  .meta({ id: 'NonPaymentReport' });
const Reported = {
  report: NonPaymentReport.nullish().describe('That the customer paid less, for the captain alone (F012).'),
  reportUntil: Moment.nullish().describe('Until then it can be reported. Null when it cannot any more.'),
};
export const CaptainRide = z
  .object({
    ...Both,
    payment: Payment,
    customer: RideCustomer,
    ...OwnPenalties,
    line: z.array(CityPlace).optional().describe(`The way of the ride. ${ONCE}`),
    turns: z.array(RideTurn).optional().describe(ONCE),
    priceAlong: z
      .array(CityPlace.extend({ price: Money }).meta({ id: 'PriceHere' }))
      .optional()
      .describe(
        `What a stop costs along the way, for a phone without internet: take the nearest point. ${ONCE}`,
      ),
    toPickup: z
      .object({ minutes: z.int(), line: z.array(CityPlace) })
      .meta({ id: 'WayToPickup' })
      .nullable()
      .describe('From where the car was last to the customer, until the arrival. Empty until it is known.'),
    wrongCode: z
      .enum(['asked', 'in_his_car', 'not_in_his_car'])
      .nullable()
      .describe(
        'The code typed without internet was wrong: the customer is asked, or has answered (RIDE-28).',
      ),
    noShowAt: Moment.nullable().describe('From when «لم يأتِ» is possible, after the arrival.'),
    commission: RideCommission.nullish().describe(
      'At the present price. Null when the ride ended in another way than completed.',
    ),
    ...Reported,
  })
  .meta({ id: 'CaptainRide' });
export type CaptainRide = z.infer<typeof CaptainRide>;

export const Offer = z
  .object({
    id: z.uuid(),
    sentAt: Moment,
    endsAt: Moment.describe('When the ring is empty.'),
    vehicleType: VehicleType,
    ...Way,
    from: RidePlace,
    to: RidePlace,
    note: z.string().nullable(),
    price: Money,
    ...Discounted,
    ...InCash,
    ...OwnPenalties,
    payment: Payment,
    metres: z.int(),
    minutes: z.int(),
    metresToPickup: z.int(),
    minutesToPickup: z.int(),
    line: z.array(CityPlace).describe('The way of the ride.'),
    customer: RideCustomer,
    commission: RideCommission.nullish().describe('What is taken when the price stays. It is a promise.'),
  })
  .meta({ id: 'Offer' });
export const Work = z
  .object({
    now: Moment.describe('The clock of the server, for the ring.'),
    atWork: z.boolean(),
    asksIfHere: z
      .object({ until: Moment })
      .meta({ id: 'AsksIfHere' })
      .nullable()
      .describe('«هل ما زلت هنا؟». Without an answer the work ends then.'),
    offer: Offer.nullable(),
    lastOffer: z
      .object({
        id: z.uuid(),
        answer: z.enum(['accepted', 'refused', 'expired', 'taken', 'cancelled']),
      })
      .meta({ id: 'LastOffer' })
      .nullable()
      .describe('How the last one ended, for a minute.'),
    ride: CaptainRide.nullable().describe('The present one, or the last one for ten minutes after its end.'),
    ...Account,
  })
  .extend({
    money: CaptainMoney.optional().describe(
      'The balance, and cash that waits for a yes. Older servers send none.',
    ),
    cases: Cases.optional().describe('What waits for this captain. Older servers send none.'),
    penalties: z
      .array(Penalty)
      .optional()
      .describe('What customers owe this captain, and news about it. Older servers send none.'),
  })
  .meta({ id: 'Work' });
export type Work = z.infer<typeof Work>;
export const CurrentRide = z
  .object({
    now: Moment,
    ride: Ride.nullable().describe('The present one, or the last one for ten minutes after its end.'),
    discount: Money.optional().describe('What is taken off the next rides. Older servers send none.'),
    cases: Cases.optional().describe('What waits for this customer. Older servers send none.'),
    ...Owed.partial().shape,
    suspension: z
      .object({ reason: z.string().describe('As the team wrote it.'), at: Moment })
      .meta({ id: 'CustomerSuspension' })
      .optional()
      .describe('Only while this customer cannot order.'),
  })
  .meta({ id: 'CurrentRide' });
export type CurrentRide = z.infer<typeof CurrentRide>;

export const RideSummary = z
  .object({
    id: z.uuid(),
    number: z.string(),
    state: z.enum(STATES),
    vehicleType: VehicleType,
    ...Way,
    from: RidePlace,
    to: RidePlace,
    price: Money,
    received: Money.nullable(),
    createdAt: Moment,
    startedAt: Moment.nullish(),
    endedAt: Moment.nullish(),
    endedBy: z.enum(['customer', 'captain', 'system']).nullish(),
    stopReason: z.enum(['customer_wants_out', 'car_broken']).nullish(),
    captain: z.string().nullish().describe('The first name.'),
    customer: z.string().nullish().describe('The first name, for the captain alone.'),
    commission: RideCommission.extend({
      day: z.iso.date().describe('The Syrian day of the offer, to which the ride belongs everywhere.'),
    })
      .meta({ id: 'SummaryCommission' })
      .nullish()
      .describe('For the captain alone, when the ride was completed.'),
    ...Reported,
    ...Rated,
    ...Discounted,
    ...InCash,
    ...OwnPenalties,
    helpUntil: Moment.nullish().describe(
      'Until then this person can complain about it, and a customer ask for a forgotten thing.',
    ),
    complaint: Complaint.nullish().describe('The one that this person wrote.'),
    lostItem: LostItem.nullish().describe('The last one of this ride.'),
  })
  .meta({ id: 'RideSummary' });
export type RideSummary = z.infer<typeof RideSummary>;
export const RideList = z.object({ rides: z.array(RideSummary) }).meta({ id: 'RideList' });
export type RideList = z.infer<typeof RideList>;

/** A ride that has ended is still shown for this long, so that both learn how. */
const TOLD_FOR = sql`interval '10 minutes'`;
const LIST = 50;

export const minutesOf = (seconds: number) => Math.ceil(seconds / 60);
export const numberOf = (number: string | number) => `N-${number}`;
const named = (place: Point, name: string | null) => ({ ...place, name });
export const lineIn = (geojson: { coordinates: [number, number][] }) =>
  geojson.coordinates.map(([longitude, latitude]) => ({ longitude, latitude }));

/** With what the discount of this customer takes off: as it was told first, because the price holds like that. */
export async function quoteFor(db: Kysely<DB>, row: QuoteRow, customerId: string): Promise<Quote> {
  const told = row.discount === null ? null : Number(row.discount);
  const price = Number(row.price);
  const about = { customerId, rideId: row.ride_id, price, told };
  const discount = await discountOn(db, about);
  const { rows } = await sql<{ on_ride: Cash | null; count: number }>`
    select cash_now(${row.ride_id}) as on_ride, (select count(*)::int from ride_penalties
      where case when ${row.ride_id}::uuid is null then customer_id = ${customerId} and state = 'open'
        else collected_by = ${row.ride_id} end) as count`.execute(db);
  const { on_ride: onRide = null, count = 0 } = rows[0] ?? {};
  // An order collects what its price told, and a running ride what was fixed with its order.
  const penalties = onRide ? onRide.penalties : Number(row.owed ?? 0);
  const [waiting, used] = [onRide?.waiting ?? 0, discount?.used ?? 0];
  const due = price + waiting - used + penalties;
  return {
    ...quoteShape(row),
    discount: discount && { ...discount, cash: due },
    cash: { price, waiting, discount: used, penalties, due },
    ...{ penaltyCount: penalties > 0 ? count : 0, terms: row.terms },
  };
}
const quoteShape = (row: QuoteRow): Quote => ({
  id: row.id,
  vehicleType: row.vehicle_type as Quote['vehicleType'],
  from: named(row.from, row.from_name),
  to: named(row.to, row.to_name),
  way: wayKindOf(row.kind, row.from_aleppo),
  aleppo:
    row.kind === 'aleppo'
      ? {
          ...{ point: row.point ?? '', pointPrice: Number(row.point_price) },
          ...{ furtherMetres: row.further_metres ?? 0, furtherPrice: Number(row.further_price) },
        }
      : null,
  price: Number(row.price),
  metres: row.metres_inside + row.metres_outside,
  minutes: minutesOf(row.seconds),
  line: lineIn(row.line),
  endsAt: row.ends_at.toISOString(),
});

/** Of the ride in `r`: the report about it, and until when there can be one. */
const reportOf = sql<z.infer<typeof NonPaymentReport> | null>`(
  select json_build_object('state', case n.state when 'waiting' then 'sent' else n.state end, 'amount', n.amount,
    'returned', case when n.state = 'accepted' then coalesce(
      (select x.amount from corrections x where x.ride_id = n.ride_id and x.state = 'posted'), 0) else 0 end,
    'words', n.words)
  from non_payment_reports n where n.ride_id = r.id)`;
const reportUntil = sql<Date | null>`(
  select u.until from (select can_be_reported_until(r.id) as until) u
  where r.state = 'completed' and u.until > clock_timestamp()
    and not exists (select from non_payment_reports n where n.ride_id = r.id))`;

type Side = 'customer' | 'captain';
/** Of the ride in `r`: what this side gave, until when it still can, and what the two write. */
const ratingBy = (side: Side) => sql<z.infer<typeof GivenRating> | null>`(
  select json_build_object('stars', g.stars, 'tags', g.tags) from ratings g
  where g.ride_id = r.id and g.side = ${side})`;
const rateUntil = (side: Side) => sql<Date | null>`(
  select u.until from (select can_be_rated_until(r.id) as until) u
  where r.state = 'completed' and u.until > clock_timestamp()
    and not exists (select from ratings g where g.ride_id = r.id and g.side = ${side}))`;
const chatFor = (side: Side) => sql<RideChat | null>`(
  select json_build_object('id', c.id, 'isOpen', c.closed_at is null, 'last', c.last_number,
    'unread', n.unread, 'text', n.text)
  from conversations c cross join lateral (
    select count(*)::int as unread, (array_agg(m.text order by m.number desc))[1] as text from messages m
    where m.conversation_id = c.id and m.writer <> ${side}
      and m.number > ${sql.ref(`c.${side}_read`)}
  ) n where c.ride_id = r.id and c.captain_id = r.captain_id)`;
const averageOf = (person: string) =>
  sql<number | null>`(select average::float8 from rating_averages where person_id = ${sql.ref(person)})`;

/** In one statement, so that everything in the answer belongs to one version. */
const rideRows = (db: Kysely<DB>, side: Side) =>
  db
    .selectFrom('rides as r')
    .innerJoin('customers as c', 'c.id', 'r.customer_id')
    .innerJoinLateral(
      (eb) =>
        eb
          .selectFrom('ride_prices as p')
          .select(['p.price', 'p.waiting'])
          .whereRef('p.ride_id', '=', 'r.id')
          .orderBy('p.id', 'desc')
          .limit(1)
          .as('p'),
      (join) => join.onTrue(),
    )
    .innerJoinLateral(
      (eb) =>
        eb
          .selectFrom('ride_prices as a')
          .innerJoin('ride_quotes as q', 'q.id', 'a.quote_id')
          .select(['q.id', 'q.metres_inside', 'q.metres_outside', 'q.seconds', 'q.turns', 'q.price_along'])
          .select(sql<{ coordinates: [number, number][] }>`st_asgeojson(q.line)::json`.as('line'))
          .whereRef('a.ride_id', '=', 'r.id')
          .orderBy('a.id', 'desc')
          .limit(1)
          .as('q'),
      (join) => join.onTrue(),
    )
    .leftJoin('captains as k', 'k.id', 'r.captain_id')
    .leftJoin('captain_work as w', 'w.captain_id', 'r.captain_id')
    .select(['r.id', 'r.number', 'r.version', 'r.state', 'r.vehicle_type', 'r.note', 'r.created_at'])
    .select(['r.from_name', 'r.to_name', 'r.state_since', 'r.search_ends_at', 'r.start_code', 'r.question'])
    .select(['r.stop_reason', 'r.is_stop_disputed', 'r.received', 'r.ended_by', 'r.arrival_seconds'])
    .select(['r.customer_id', 'r.captain_id', 'c.first_name as customer_name', 'p.price'])
    .select('p.waiting as waited')
    .select([
      'q.id as quote_id',
      'q.metres_inside',
      'q.metres_outside',
      'q.seconds',
      'q.turns',
      'q.price_along',
    ])
    .select([
      'q.line',
      'k.first_name',
      'k.last_name',
      'r.car_type as car',
      'r.car_model as model',
      'r.car_colour as colour',
      'r.car_plate as plate',
    ])
    .leftJoin('share_links as l', (join) =>
      join.onRef('l.ride_id', '=', 'r.id').on('l.stopped_at', 'is', null).on('r.ended_by', 'is', null),
    )
    .select(['w.place_at', 'r.marks', 'l.token as share_token', WAY_OF_RIDE.as('way')])
    .select(
      sql<{ coordinates: [number, number][] } | null>`st_asgeojson(r.arrival_line)::json`.as('arrival_line'),
    )
    .select([
      placeOf('r.from_place').$notNull().as('from'),
      placeOf('r.to_place').$notNull().as('to'),
      placeOf('w.place').as('position'),
      sql<Date>`clock_timestamp()`.as('now'),
      sql<boolean>`exists (select from photos where captain_id = r.captain_id)`.as('has_photo'),
      sql<number>`(select count(*)::int from rides d where d.customer_id = r.customer_id and d.state = 'completed')`.as(
        'customer_rides',
      ),
      sql<number>`coalesce((select free_minutes from ride_quotes where id = r.quote_id),
        setting_at('noShowMinutes')::int)`.as('no_show_minutes'),
      WAITING_SINCE(sql.ref('r.id')).as('waiting_since'),
      sql<string | null>`(select kind from ride_events
        where ride_id = r.id and kind in ('in_his_car', 'not_in_his_car') limit 1)`.as('said_about_car'),
      sql<{ state: State; at: string }[]>`(
        select json_agg(json_build_object('state', to_state, 'at', happened_at) order by id)
        from ride_events where ride_id = r.id and to_state is not null)`.as('steps'),
      sql<RideCommission | null>`(
        select commission_shown(p.price, m.terms_id, m.room_day, m.room_month)
          || jsonb_build_object('isReturned', is_commission_returned(r.id)) from ride_commissions m
        where m.ride_id = r.id and r.state in ('accepted', 'arrived', 'in_progress', 'completed'))`.as(
        'commission',
      ),
      sql<string | null>`(select price - waiting from ride_prices
        where ride_id = r.id and why <> 'stopped' order by id desc limit 1)`.as('agreed_price'),
      reportOf.as('report'),
      reportUntil.as('report_until'),
      ...([
        chatFor(side).as('chat'),
        callOf(side).as('call'),
        callsAreOpen.as('calls_are_open'),
        ratingBy(side).as('my_rating'),
        rateUntil(side).as('rate_until'),
        discountOf(side).as('discount'),
      ] as const),
      ...([
        cashOf.as('cash'),
        penaltyCountOf.as('penalty_count'),
        ownPenaltiesOf(sql`r.captain_id`).as('own_penalties'),
        termsOf.as('terms'),
        promisedOf.as('promised_at'),
        waitingOf.as('waiting'),
        endingOf(side).as('ending'),
      ] as const),
      averageOf('r.captain_id').as('captain_rating'),
      averageOf('r.customer_id').as('customer_rating'),
    ]);
type Row = Awaited<ReturnType<ReturnType<typeof rideRows>['executeTakeFirstOrThrow']>>;

function both(row: Row, side: Side) {
  const { received, state } = row;
  const steps = row.steps.map(({ state, at }) => ({ state, at: new Date(at).toISOString() }));
  const price = Number(row.price);
  return {
    id: row.id,
    number: numberOf(row.number),
    version: row.version,
    state: state as State,
    vehicleType: row.vehicle_type as Ride['vehicleType'],
    way: row.way,
    from: named(row.from, row.from_name),
    to: named(row.to, row.to_name),
    note: row.note,
    ...{ price, discount: row.discount, cash: row.cash, penaltyCount: row.penalty_count },
    ...{ terms: row.terms, promisedAt: row.promised_at?.toISOString() ?? null },
    ...{ waiting: row.waiting, ending: row.ending },
    metres: row.metres_inside + row.metres_outside,
    minutes: minutesOf(row.seconds),
    createdAt: row.created_at.toISOString(),
    steps,
    endedBy: row.ended_by as Ride['endedBy'],
    stop: row.stop_reason
      ? {
          reason: row.stop_reason as z.infer<typeof Stop>['reason'],
          isDisputed: row.is_stop_disputed,
          isAsked: row.marks.includes(UNCONFIRMED),
          agreedPrice: Number(row.agreed_price),
        }
      : null,
    receipt:
      received === null ? null : { price, received: Number(received), at: row.state_since.toISOString() },
    ...{ canCall: canCall(row.chat, row.calls_are_open), call: callFor(row.call, side) },
    ...{ chat: row.chat, myRating: row.my_rating, rateUntil: row.rate_until?.toISOString() ?? null },
  };
}

export const startCodeOf = (secrets: Secrets, { id, start_code }: Pick<Row, 'id' | 'start_code'>) =>
  start_code && secrets.decrypt(start_code, id, 'startCode').toString();

/** The address of a shared ride: short enough for a message, and nobody guesses it. */
export const shareUrlOf = (secrets: Secrets, rideId: string, token: Buffer): string =>
  new URL(`/r/${secrets.decrypt(token, rideId, 'share')}`, requiredSetting('CUSTOMER_WEB_URL')).href;

type CustomerRow = Row & { cancelling: Ride['cancelling'] };
function forCustomer(row: CustomerRow, secrets: Secrets): Ride {
  const isOn = (DRIVEN as string[]).includes(row.state);
  return {
    ...both(row, 'customer'),
    now: row.now.toISOString(),
    quoteId: row.quote_id,
    searchEndsAt: row.state === 'searching' ? row.search_ends_at.toISOString() : null,
    cancelling: row.cancelling,
    captain:
      row.captain_id === null
        ? null
        : {
            firstName: row.first_name ?? '',
            lastName: row.last_name ?? '',
            vehicleType: row.car as Ride['vehicleType'],
            model: row.model ?? '',
            colour: row.colour ?? '',
            plate: row.plate ?? '',
            hasPhoto: row.has_photo,
            rating: row.captain_rating,
            position: isOn ? row.position : null,
            positionAt: isOn ? (row.place_at?.toISOString() ?? null) : null,
            minutes: isOn && row.arrival_seconds !== null ? minutesOf(row.arrival_seconds) : null,
            line:
              row.state === 'in_progress'
                ? lineIn(row.line)
                : row.state === 'accepted' && row.arrival_line
                  ? lineIn(row.arrival_line)
                  : null,
          },
    code: startCodeOf(secrets, row),
    question: row.question as Ride['question'],
    shareUrl: row.share_token && shareUrlOf(secrets, row.id, row.share_token),
  };
}

const forCaptain = (row: Row): CaptainRide => ({
  ...both(row, 'captain'),
  payment: 'cash',
  ownPenalties: Number(row.own_penalties),
  customer: { firstName: row.customer_name, rides: row.customer_rides, rating: row.customer_rating },
  line: lineIn(row.line),
  turns: row.turns as unknown as Turn[],
  // With the waiting, like every other price of this ride.
  priceAlong: (row.price_along as unknown as NonNullable<CaptainRide['priceAlong']>).map((point) => ({
    ...{ longitude: point.longitude, latitude: point.latitude },
    price: point.price + Number(row.waited),
  })),
  toPickup:
    row.state === 'accepted'
      ? {
          minutes: minutesOf(row.arrival_seconds ?? 0),
          line: row.arrival_line ? lineIn(row.arrival_line) : [],
        }
      : null,
  wrongCode: row.marks.includes('code_wrong_offline')
    ? ((row.said_about_car ?? 'asked') as CaptainRide['wrongCode'])
    : null,
  noShowAt:
    row.state === 'arrived'
      ? new Date(
          (row.waiting_since ?? row.state_since).getTime() + row.no_show_minutes * 60_000,
        ).toISOString()
      : null,
  ...{ commission: row.commission, report: row.report },
  reportUntil: row.report_until?.toISOString() ?? null,
});

export async function rideForCustomer(db: Kysely<DB>, secrets: Secrets, id: string, customerId: string) {
  const row = await rideRows(db, 'customer')
    .select(cancellingOf.as('cancelling'))
    .where('r.id', '=', id)
    .where('r.customer_id', '=', customerId)
    .executeTakeFirst();
  if (!row) throw notFound();
  return forCustomer(row, secrets);
}
export async function rideForCaptain(db: Kysely<DB>, id: string, captainId: string) {
  const row = await rideRows(db, 'captain')
    .where('r.id', '=', id)
    .where('r.captain_id', '=', captainId)
    .executeTakeFirst();
  if (!row) throw notFound();
  return forCaptain(row);
}

/** The latest ride of somebody, while it is on or has just ended. */
const latest = (db: Kysely<DB>, whose: 'r.customer_id' | 'r.captain_id', id: string) =>
  rideRows(db, whose === 'r.customer_id' ? 'customer' : 'captain')
    .select(cancellingOf.as('cancelling'))
    .where(whose, '=', id)
    .where(
      sql<boolean>`(r.ended_by is null or r.id in (
        select e.ride_id from ride_events e
        where e.ride_id = r.id and e.to_state = r.state and e.received_at > clock_timestamp() - ${TOLD_FOR}))`,
    )
    .orderBy(sql`r.ended_by is null`, 'desc')
    .orderBy('r.created_at', 'desc')
    .limit(1)
    .executeTakeFirst();

export async function currentRide(
  db: Kysely<DB>,
  secrets: Secrets,
  customerId: string,
): Promise<CurrentRide> {
  const row = await latest(db, 'r.customer_id', customerId);
  const now =
    row?.now ?? (await sql<{ now: Date }>`select clock_timestamp() as now`.execute(db)).rows[0]?.now;
  const { rows } = await sql<{ discount: string; reason: string | null; at: Date | null }>`
    select discount_of(${customerId})::text as discount, s.reason, s.suspended_at as at
      from (select) as one left join customer_suspensions s on s.customer_id = ${customerId}
        and s.ended_at is null and (s.until is null or s.until > clock_timestamp())`.execute(db);
  const [{ discount, reason, at } = { discount: 0, reason: null, at: null }] = rows;
  return {
    now: (now ?? new Date()).toISOString(),
    ride: row ? forCustomer(row, secrets) : null,
    discount: Number(discount),
    cases: await casesFor(db, 'customer', customerId),
    ...(await owedBy(db, customerId)),
    ...(reason && at && { suspension: { reason, at: at.toISOString() } }),
  };
}

export async function listRides(
  db: Kysely<DB>,
  whose: 'r.customer_id' | 'r.captain_id',
  id: string,
  before?: string,
  only?: string,
): Promise<RideList> {
  const side = whose === 'r.customer_id' ? 'customer' : 'captain';
  const rows = await db
    .selectFrom('rides as r')
    .leftJoin('captains as k', 'k.id', 'r.captain_id')
    .innerJoin('customers as c', 'c.id', 'r.customer_id')
    .select(['r.id', 'r.number', 'r.state', 'r.vehicle_type', 'r.from_name', 'r.to_name', 'r.received'])
    .select([
      'r.created_at',
      WAY_OF_RIDE.as('way'),
      placeOf('r.from_place').$notNull().as('from'),
      placeOf('r.to_place').$notNull().as('to'),
      sql<string>`(select price from ride_prices where ride_id = r.id order by id desc limit 1)`.as('price'),
      ...(['r.ended_by', 'r.stop_reason', 'r.state_since', 'k.first_name'] as const),
      'c.first_name as customer_name',
      sql<Date | null>`(select max(happened_at) from ride_events
        where ride_id = r.id and to_state = 'in_progress')`.as('started_at'),
      sql<(RideCommission & { day: string }) | null>`(
        select commission_shown(m.price, m.terms_id, m.room_day, m.room_month) || jsonb_build_object('day', m.day, 'isReturned', is_commission_returned(r.id))
        from ride_commissions m where m.ride_id = r.id and m.price is not null)`.as('commission'),
      reportOf.as('report'),
      reportUntil.as('report_until'),
      ratingBy(side).as('my_rating'),
      rateUntil(side).as('rate_until'),
      ...([
        discountOf(side).as('discount'),
        cashOf.as('cash'),
        penaltyCountOf.as('penalty_count'),
        ownPenaltiesOf(sql`r.captain_id`).as('own_penalties'),
        helpUntil.as('help_until'),
        complaintBy(side).as('complaint'),
        lostItemFor(side).as('lost_item'),
      ] as const),
    ])
    .where(whose, '=', id)
    .$if(only !== undefined, (query) => query.where('r.id', '=', only as string))
    // The number rises like the time. A ride of somebody else, or none, has nothing before it.
    .$if(before !== undefined, (query) =>
      query.where('r.number', '<', (eb) =>
        eb
          .selectFrom('rides as r')
          .select('r.number')
          .where('r.id', '=', before ?? '')
          .where(whose, '=', id),
      ),
    )
    .orderBy('r.number', 'desc')
    .limit(LIST)
    .execute();
  return {
    rides: rows.map((row) => ({
      id: row.id,
      number: numberOf(row.number),
      state: row.state as State,
      vehicleType: row.vehicle_type as Ride['vehicleType'],
      way: row.way,
      from: named(row.from, row.from_name),
      to: named(row.to, row.to_name),
      price: Number(row.price),
      received: row.received === null ? null : Number(row.received),
      createdAt: row.created_at.toISOString(),
      startedAt: row.started_at?.toISOString() ?? null,
      endedAt: row.ended_by === null ? null : row.state_since.toISOString(),
      endedBy: row.ended_by as Ride['endedBy'],
      stopReason: row.stop_reason as z.infer<typeof Stop>['reason'] | null,
      captain: row.first_name,
      customer: whose === 'r.captain_id' ? row.customer_name : null,
      ...(whose === 'r.captain_id'
        ? {
            ...{ commission: row.commission, report: row.report },
            reportUntil: row.report_until?.toISOString() ?? null,
            ownPenalties: Number(row.own_penalties),
          }
        : { commission: null }),
      ...{ myRating: row.my_rating, rateUntil: row.rate_until?.toISOString() ?? null },
      ...{ discount: row.discount, complaint: row.complaint, lostItem: row.lost_item },
      ...{ cash: row.cash, penaltyCount: row.penalty_count },
      helpUntil: row.help_until?.toISOString() ?? null,
    })),
  };
}

/** One ride as it stands in «رحلاتي». */
export async function summaryForCaptain(db: Kysely<DB>, id: string, captainId: string): Promise<RideSummary> {
  const [ride] = (await listRides(db, 'r.captain_id', captainId, undefined, id)).rides;
  if (!ride) throw notFound();
  return ride;
}

const ANSWER = { missed: 'expired' } as Record<string, NonNullable<Work['lastOffer']>['answer']>;

/** Everything the app of a captain shows, in one answer. */
export async function workOf(db: Kysely<DB>, captainId: string): Promise<Work> {
  // The offer first: when it is accepted in between, the ride is there already, and never neither of them.
  const offer = await db
    .selectFrom('ride_offers as o')
    .innerJoin('rides as r', 'r.id', 'o.ride_id')
    .innerJoin('customers as c', 'c.id', 'r.customer_id')
    // The way that the price is for. After another destination it is not the one of the order.
    .innerJoin('ride_quotes as q', (join) =>
      join.on(
        'q.id',
        '=',
        sql<string>`(select quote_id from ride_prices where ride_id = r.id and quote_id is not null
          order by id desc limit 1)`,
      ),
    )
    .select(['o.id', 'o.sent_at', 'o.ends_at', 'o.metres', 'o.seconds', 'o.answer', 'r.vehicle_type'])
    .select(['r.from_name', 'r.to_name', 'r.note', 'c.first_name', WAY_OF_RIDE.as('way')])
    .select(['q.metres_inside', 'q.metres_outside', 'q.seconds as ride_seconds'])
    .select([
      placeOf('r.from_place').$notNull().as('from'),
      placeOf('r.to_place').$notNull().as('to'),
      sql<string>`(select price from ride_prices where ride_id = r.id order by id desc limit 1)`.as('price'),
      sql<number>`(select count(*)::int from rides d where d.customer_id = r.customer_id and d.state = 'completed')`.as(
        'customer_rides',
      ),
      averageOf('r.customer_id').as('customer_rating'),
      sql<{ coordinates: [number, number][] }>`st_asgeojson(q.line)::json`.as('line'),
      sql<boolean>`o.answer is null and o.ends_at > clock_timestamp()`.as('is_open'),
      sql<boolean>`coalesce(o.answered_at, o.ends_at) > clock_timestamp() - interval '1 minute'`.as(
        'is_recent',
      ),
      sql<RideCommission | null>`(select commission_shown(
          (select price from ride_prices where ride_id = r.id order by id desc limit 1),
          t.terms_id, o.room_day, o.room_month)
        from ride_quotes t where t.id = r.quote_id and o.day is not null)`.as('commission'),
      discountOf('captain').as('discount'),
      ...([
        cashOf.as('cash'),
        penaltyCountOf.as('penalty_count'),
        ownPenaltiesOf(sql`${captainId}`).as('own_penalties'),
      ] as const),
    ])
    .where('o.captain_id', '=', captainId)
    .orderBy('o.sent_at', 'desc')
    .limit(1)
    .executeTakeFirst();
  const [work, ride] = await Promise.all([
    db
      .selectFrom(
        sql<{ now: Date; at_work_since: Date | null; asked_until: Date | null }>`(
          select clock_timestamp() as now, w.at_work_since,
            w.asked_at + make_interval(mins => setting_at('stillHereMinutes')::int) as asked_until
          from (select ${captainId}::uuid as captain_id) as me left join captain_work w using (captain_id)
        )`.as('w'),
      )
      .selectAll()
      .executeTakeFirstOrThrow(),
    latest(db, 'r.captain_id', captainId),
  ]);
  // After the ride: when it ended in between, the news come with the next answer and not beside a ride that is on.
  const account = await accountOf(db, captainId);
  const money = await captainMoneyOf(db, captainId);
  const cases = await casesFor(db, 'captain', captainId);
  const penalties = await penaltiesFor(db, 'captain', captainId);
  const isOnRide = ride !== undefined && !hasEnded(ride.state);
  return {
    ...{ ...account, ...(isOnRide && { suspension: null }) },
    now: work.now.toISOString(),
    atWork: work.at_work_since !== null,
    asksIfHere: work.asked_until && { until: work.asked_until.toISOString() },
    offer: offer?.is_open
      ? {
          id: offer.id,
          sentAt: offer.sent_at.toISOString(),
          endsAt: offer.ends_at.toISOString(),
          vehicleType: offer.vehicle_type as Ride['vehicleType'],
          way: offer.way,
          from: named(offer.from, offer.from_name),
          to: named(offer.to, offer.to_name),
          note: offer.note,
          price: Number(offer.price),
          payment: 'cash',
          metres: offer.metres_inside + offer.metres_outside,
          minutes: minutesOf(offer.ride_seconds),
          metresToPickup: offer.metres,
          minutesToPickup: minutesOf(offer.seconds),
          line: lineIn(offer.line),
          customer: {
            ...{ firstName: offer.first_name, rides: offer.customer_rides },
            rating: offer.customer_rating,
          },
          ...{ commission: offer.commission, discount: offer.discount },
          ...{ cash: offer.cash, penaltyCount: offer.penalty_count },
          ownPenalties: Number(offer.own_penalties),
        }
      : null,
    lastOffer:
      // One that we took back ends without a word: the page says why there is no work.
      offer && !offer.is_open && offer.is_recent && offer.answer !== 'called_back'
        ? { id: offer.id, answer: ANSWER[offer.answer ?? 'missed'] ?? (offer.answer as 'taken') }
        : null,
    ride: ride ? forCaptain(ride) : null,
    ...{ money, cases, penalties },
  };
}
