// S-026: what the acceptance tests of the server and of the panel share: phones that complain, answer and ask for a
// forgotten thing, and a team that decides. Amounts are minor units: 200_00 is 200 SYP.
import type { TestEnvironment } from '../src/index.ts';
import { office } from './captains.ts';
import { correct, corrected } from './corrections.ts';
import { ask } from './phones.ts';
import { good, type Json } from './rides.ts';
import type { Staff } from './staff.ts';

type Phone = { token: string };
type Asks = Pick<Staff, 'cookie'>;

export type CustomerKind = 'paid_more' | 'captain_rude' | 'driving' | 'other';
export type CaptainKind = 'customer_behaviour' | 'car_damage' | 'other';
/** What a phone reads about a complaint: one of its own, or one about which it was asked or that was decided. */
export type Complaint = Json & {
  id: string;
  /** «S-207». */
  number: string;
  isMine: boolean;
  kind: CustomerKind | CaptainKind;
  paid: number | null;
  words: string | null;
  state: 'open' | 'closed';
  /** Until when we answer, and whether that has passed. */
  answerBy: string;
  isLate: boolean;
  asked: { until: string; isAnswered: boolean; isOver: boolean; answer: string | null } | null;
  reason: string | null;
  /** What came back, and what the team confirmed as paid. */
  refund: number | null;
  confirmed: number | null;
  ride: Json & { id: string; number: string; price: number; cashDue: number };
};
export type LostItem = Json & {
  id: string;
  words: string;
  state: 'asked' | 'late' | 'found' | 'not_found' | 'returned';
};
export type Cases = {
  asked: Complaint[];
  closed: Complaint[];
  warning: (Json & { id: string; words: string; by: string }) | null;
  lostItems: LostItem[];
};
/** The cash of a ride with a discount. */
export type Discount = { used: number; cash: number; left?: number | null };

// What phones send ------------------------------------------------------------------------------------------

type New = { kind?: CustomerKind | CaptainKind; paid?: number | null; words?: string | null; key?: string };
export const complain = (
  nawaina: TestEnvironment,
  { token }: Phone,
  rideId: unknown,
  { kind = 'paid_more', paid, words, key }: New = {},
) =>
  ask(nawaina, 'POST', `rides/${rideId}/complaint`, {
    ...{ token, body: { kind, ...(paid !== undefined && { paid }), ...(words !== undefined && { words }) } },
    ...(key && { key }),
  });
export const complained = async (nawaina: TestEnvironment, phone: Phone, rideId: unknown, about: New) =>
  good(await complain(nawaina, phone, rideId, about)) as Complaint;
export const askAbout = (nawaina: TestEnvironment, { token }: Phone, id: string) =>
  ask(nawaina, 'GET', `complaints/${id}`, { token });
export const complaintOf = async (nawaina: TestEnvironment, phone: Phone, id: string) =>
  good(await askAbout(nawaina, phone, id)) as Complaint;
export const answerComplaint = (
  nawaina: TestEnvironment,
  { token }: Phone,
  id: string,
  words: string,
  key?: string,
) => ask(nawaina, 'POST', `complaints/${id}/answer`, { token, body: { words }, ...(key && { key }) });
export const readWarning = (nawaina: TestEnvironment, { token }: Phone, id: string) =>
  ask(nawaina, 'POST', `warnings/${id}/read`, { token, body: {} });

export const lose = (nawaina: TestEnvironment, { token }: Phone, rideId: unknown, words: string) =>
  ask(nawaina, 'POST', `rides/${rideId}/lost-item`, { token, body: { words } });
export const sayFound = (nawaina: TestEnvironment, { token }: Phone, id: string, found: boolean) =>
  ask(nawaina, 'POST', `lost-items/${id}/answer`, { token, body: { found } });

/** What waits for the person, with everything else that their app shows. */
export const casesOf = async (nawaina: TestEnvironment, { token }: Phone, app: 'customer' | 'captain') =>
  good(await ask(nawaina, 'GET', app === 'customer' ? 'rides/current' : 'captain/work', { token }))
    .cases as Cases;

/** A ride as «رحلاتي» lists it. */
export type ListedCase = Json & {
  id: string;
  /** Until when somebody can complain or ask for a forgotten thing. Null when nobody can. */
  helpUntil: string | null;
  complaint: Complaint | null;
  lostItem: LostItem | null;
  discount: Discount | null;
};
export async function listedCase(
  nawaina: TestEnvironment,
  { token }: Phone,
  app: 'customer' | 'captain',
  rideId: string,
) {
  const path = app === 'customer' ? 'rides' : 'captain/rides';
  const { rides } = good(await ask(nawaina, 'GET', path, { token })) as { rides: ListedCase[] };
  const found = rides.find(({ id }) => id === rideId);
  if (!found) throw new Error('This person does not see the ride');
  return found;
}

// What the team does ----------------------------------------------------------------------------------------

export type ComplaintRow = Json & {
  id: string;
  number: string;
  state: 'open' | 'waiting' | 'closed';
  isLate: boolean;
};
export const complaintsAt = async (nawaina: TestEnvironment, staff: Asks) =>
  good(await office(nawaina, staff, 'GET', 'complaints')) as Json & {
    complaints: ComplaintRow[];
    lostItems: (LostItem & Json)[];
  };
export const complaintAt = async (nawaina: TestEnvironment, staff: Asks, id: string) =>
  good(await office(nawaina, staff, 'GET', `complaints/${id}`));
export const askOther = (nawaina: TestEnvironment, staff: Asks, id: string, key?: string) =>
  office(nawaina, staff, 'POST', `complaints/${id}/ask`, {}, key);
/** Of a complaint of a customer. `paid` is what the team confirms. */
export const refund = (
  nawaina: TestEnvironment,
  staff: Asks,
  id: string,
  paid: number,
  reason = 'السعر المقفل لا يزيد بسبب الزحام.',
  key?: string,
) => office(nawaina, staff, 'POST', `complaints/${id}/refund`, { paid, reason }, key);
export const refunded = async (
  nawaina: TestEnvironment,
  staff: Asks,
  id: string,
  paid: number,
  reason?: string,
) =>
  good(await refund(nawaina, staff, id, paid, reason)) as {
    state: 'posted' | 'waiting';
    correctionId: string;
  };
/** Without money: also the written answer to a captain. */
export const closeComplaint = (
  nawaina: TestEnvironment,
  staff: Asks,
  id: string,
  reason: string,
  key?: string,
) => office(nawaina, staff, 'POST', `complaints/${id}/close`, { reason }, key);
export const warn = (nawaina: TestEnvironment, staff: Asks, id: string, words: string) =>
  office(nawaina, staff, 'POST', `complaints/${id}/warning`, { words });
/** A refund that was wrong. The complaint stays closed. */
export const takeBack = (nawaina: TestEnvironment, staff: Asks, complaintId: string, reason = 'خطأ منا') =>
  correct(nawaina, staff, { complaintId } as never, reason);
export const takenBack = (nawaina: TestEnvironment, staff: Asks, complaintId: string) =>
  corrected(nawaina, staff, { complaintId } as never, 'خطأ منا');

export const writeFound = (nawaina: TestEnvironment, staff: Asks, id: string, found: boolean) =>
  office(nawaina, staff, 'POST', `lost-items/${id}/answer`, { found });
export const writeReturned = (nawaina: TestEnvironment, staff: Asks, id: string) =>
  office(nawaina, staff, 'POST', `lost-items/${id}/return`, {});

// What the tests look at ------------------------------------------------------------------------------------

/** What the ledger holds for a customer, counted from its lines. */
export async function discountOf(nawaina: TestEnvironment, { id }: { id: string }): Promise<number> {
  const [row] = await nawaina.query<{ sum: string }>(
    `select coalesce(-sum(l.amount), 0)::text as sum from ledger_accounts a join ledger_lines l on l.account_id = a.id
     where a.kind = 'customer_discount' and a.owner_id = $1`,
    [id],
  );
  return Number(row?.sum ?? 0);
}

/**
 * Everything about complaints, forgotten things and warnings happened this much earlier. Reads the names of the
 * columns from the database, so that it knows only the tables of the spec.
 */
export async function letCasesAge(nawaina: TestEnvironment, hours: number): Promise<void> {
  const columns = await nawaina.query<{ table: string; names: string[] }>(`
    select table_name as table, array_agg(column_name::text) as names from information_schema.columns
    where table_schema = 'public' and data_type like 'timestamp%'
      and table_name in ('complaints', 'lost_items', 'warnings') group by table_name`);
  if (columns.length === 0) throw new Error('Nobody writes down when somebody complained');
  const changes = columns.map(
    ({ table, names }) =>
      `update ${table} set ${names.map((name) => `${name} = ${name} - interval '${hours} hours'`).join()};`,
  );
  await nawaina.query(`begin; set local session_replication_role = replica; ${changes.join('\n')} commit;`);
}
