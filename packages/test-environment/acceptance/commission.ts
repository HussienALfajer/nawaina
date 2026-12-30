// S-021: what the acceptance tests of the server, of the panel and of the captain app share: rides that cost a
// commission, terms that began long ago, and days that pass. Amounts are minor units: 1_000_00 is 1,000 SYP.
import type { TestEnvironment } from '../src/index.ts';
import { approveTariff, periods, type Rates } from './city.ts';
import {
  accept,
  act,
  type Captain,
  type Customer,
  good,
  HERE,
  type Json,
  orderNow,
  rideOf,
  ring,
  setAtWork,
  THERE,
  workOf,
  works,
} from './rides.ts';
import type { Staff } from './staff.ts';

/** Rate in hundredths of a percent: 10% is 1000. */
export type Terms = {
  rate: number;
  capRide: number;
  capDay: number;
  capMonth: number;
  margin: number;
};
/** D-067. */
export const TERMS: Terms = {
  ...{ rate: 1_000, capRide: 100_00, capDay: 200_00, capMonth: 3_750_00, margin: 200_00 },
};

/** What a captain reads about one ride: on the offer, during it and on the receipt. */
export type Commission = {
  /** What is taken. Nothing while it is free. */
  amount: number;
  /** The same under the same caps, also while it is free. */
  wouldBe: number;
  isFree: boolean;
  rate: number;
  /** The cap that made it less than the rate. */
  limit: 'ride' | 'day' | 'month' | null;
  cap: number | null;
  /** What was left until that cap before this ride. */
  left: number | null;
};
export type Standing = {
  state: 'free' | 'enough' | 'low' | 'belowZero' | 'paused';
  /** How many rides the balance still covers. */
  covers: number | null;
  margin: number;
  /** The first moment at which a commission is taken again. */
  freeUntil: string | null;
};

/**
 * Terms that count from now on, as if they had been announced long ago: past the seven days, which the owner of the
 * database alone can do. A free period is one without `isFree: false` before them.
 */
export async function setTerms(
  nawaina: TestEnvironment,
  terms: Partial<Terms> & { isFree?: boolean } = {},
): Promise<void> {
  const { rate, capRide, capDay, capMonth, margin, isFree = false } = { ...TERMS, ...terms };
  await nawaina.query(`begin; set local session_replication_role = replica;
    delete from commission_terms where starts_at > clock_timestamp();
    insert into commission_terms (rate, cap_ride, cap_day, cap_month, margin, is_waived, starts_at, made_at, reason)
      values (${rate}, ${capRide}, ${capDay}, ${capMonth}, ${margin}, ${isFree}, clock_timestamp(),
        clock_timestamp() - interval '8 days', 'a test');
    commit;`);
}

/** Every ride costs exactly this from now on, wherever it goes. */
export const priceIs = (nawaina: TestEnvironment, owner: Staff, price: number): Promise<void> =>
  ratesAre(nawaina, owner, { opening: price, kmInside: 0, kmOutside: 0, minute: 0, minimum: 10_00 });

/** From now on, also when they are higher: people are told of that a day before, which no test waits for. */
export async function ratesAre(nawaina: TestEnvironment, owner: Staff, rates: Rates): Promise<void> {
  const [last] = await nawaina.query<{ id: string }>('select id from tariffs order by number desc limit 1');
  const answer = await approveTariff(nawaina, owner, periods(rates), 'midnight', last?.id ?? null);
  if (answer.status !== 201) throw new Error(`${answer.status} ${await answer.text()}`);
  await nawaina.query(`begin; set local session_replication_role = replica;
    update tariffs set saved_at = now(), starts_at = now() where starts_at > now(); commit;`);
}

export type Offered = Json & { id: string; price: number; commission: Commission };
type Both = { captain: Captain; customer: Customer };

/** At work alone, asked for a new ride, and not answered yet. */
export async function offered(nawaina: TestEnvironment, { captain, customer }: Both) {
  await works(nawaina, captain, HERE);
  const { id } = await orderNow(nawaina, customer, { vehicleType: captain.vehicleType });
  return { rideId: id, offer: (await ring(nawaina, captain)) as unknown as Offered };
}
/** From the acceptance to the start of the ride. */
export async function takeAndStart(
  nawaina: TestEnvironment,
  { captain, customer }: Both,
  { rideId, offer }: { rideId: string; offer: Offered },
): Promise<void> {
  good(await accept(nawaina, captain, offer.id));
  good(await act(nawaina, captain, rideId, 'arrive'));
  const { code } = good(await rideOf(nawaina, customer, rideId));
  good(await act(nawaina, captain, rideId, 'start', { code }));
}
/** A whole ride. Afterwards the captain is off work, so that the next one of the test goes to whom it should. */
export async function drive(nawaina: TestEnvironment, both: Both, { received = 0 } = {}) {
  const found = await offered(nawaina, both);
  await takeAndStart(nawaina, both, found);
  good(
    await act(nawaina, both.captain, found.rideId, 'finish', {
      ...{ place: THERE, received: received || found.offer.price },
    }),
  );
  const receipt = await commissionOf(nawaina, both.captain);
  good(await setAtWork(nawaina, both.captain, false));
  return { ...found, receipt };
}

/** What the phone shows beside the present ride, or the last one. */
export const commissionOf = async (nawaina: TestEnvironment, captain: Pick<Captain, 'token'>) =>
  (good(await workOf(nawaina, captain as Captain)).ride as { commission: Commission }).commission;
export const standingOf = async (nawaina: TestEnvironment, captain: Pick<Captain, 'token'>) =>
  (good(await workOf(nawaina, captain as Captain)).money as { balance: number; standing: Standing }).standing;

/** What the ledger took for a ride, less what was given back: entries and their sum. */
export async function takenFor(nawaina: TestEnvironment, rideId: string) {
  const [row] = await nawaina.query<{ entries: number; sum: string }>(
    `select count(distinct e.id)::int as entries, coalesce(sum(l.amount), 0)::text as sum
     from ledger_entries e join ledger_lines l on l.entry_id = e.id join ledger_accounts a on a.id = l.account_id
     where e.kind = 'commission' and e.source_id = $1 and a.kind = 'captain_balance'`,
    [rideId],
  );
  return { entries: row?.entries ?? 0, amount: Number(row?.sum ?? 0) };
}

/**
 * Midnight has passed this often for a captain: every day that was written down for them moves back, and no moment
 * does. Reads the names of the columns from the database, so that it knows only the tables of the spec.
 */
export async function letMidnightPass(nawaina: TestEnvironment, { id }: Pick<Captain, 'id'>, days = 1) {
  const columns = await nawaina.query<{ table: string; name: string }>(`
    select table_name as table, column_name as name from information_schema.columns
    where table_schema = 'public' and data_type = 'date' and table_name in ('ride_offers', 'ride_commissions')`);
  if (columns.length === 0) throw new Error('No day is written down anywhere');
  const changes = columns.map(
    ({ table, name }) => `update ${table} set ${name} = ${name} - ${days} where captain_id = '${id}';`,
  );
  await nawaina.query(`begin; set local session_replication_role = replica; ${changes.join('\n')} commit;`);
}
/** To another day of the same month, whichever day today is: what was taken counts for the month and not for today. */
export async function letItBeAnotherDay(nawaina: TestEnvironment, captain: Pick<Captain, 'id'>) {
  const [today] = await nawaina.query<{ day: number }>(
    `select extract(day from clock_timestamp() at time zone 'Asia/Damascus')::int as day`,
  );
  await letMidnightPass(nawaina, captain, today?.day === 1 ? -1 : 1);
}
