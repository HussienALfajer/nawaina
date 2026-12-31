// S-027: what the acceptance tests of the server and of the panel share: a team that looks at signals and suspends
// customers, and a clock that can be moved for the whole database.
import type { TestEnvironment } from '../src/index.ts';
import { office } from './captains.ts';
import { ask } from './phones.ts';
import { good, type Json, type Point } from './rides.ts';
import type { Staff } from './staff.ts';

type Asks = Pick<Staff, 'cookie'>;
type Phone = { token: string };
type Whom = { id: string };

/** The six of the spec, in its order. */
export type Pattern = 'drives' | 'pair' | 'phone' | 'place' | 'cancels' | 'average';
export type SignalState = 'new' | 'asked' | 'warned' | 'suspended' | 'nothing';
export type SignalRow = Json & {
  id: string;
  pattern: Pattern;
  state: SignalState;
  person: { id: string; side: 'customer' | 'captain'; name: string };
};
export type SignalPage = SignalRow & {
  /** What was seen, one line each, the oldest first. */
  evidence: (Json & { at: string | null })[];
  /** With several accounts on one phone: each of them. */
  accounts: { id: string; side: 'customer' | 'captain'; name: string; isSuspended: boolean }[];
  conversationId: string | null;
  reason: string | null;
  by: string | null;
};

export const signalsAt = async (nawaina: TestEnvironment, staff: Asks) =>
  good(await office(nawaina, staff, 'GET', 'signals')) as Json & { fresh: number; signals: SignalRow[] };
export const signalAt = async (nawaina: TestEnvironment, staff: Asks, id: string) =>
  good(await office(nawaina, staff, 'GET', `signals/${id}`)) as SignalPage;
/** Of this person and pattern: those that nobody has closed. */
export const openSignals = async (
  nawaina: TestEnvironment,
  staff: Asks,
  { id }: Whom,
  pattern: Pattern,
): Promise<SignalRow[]> =>
  (await signalsAt(nawaina, staff)).signals.filter(
    (one) => one.person.id === id && one.pattern === pattern && one.state !== 'nothing',
  );

export const askThem = (nawaina: TestEnvironment, staff: Asks, id: string) =>
  office(nawaina, staff, 'POST', `signals/${id}/ask`, {});
export const warnThem = (nawaina: TestEnvironment, staff: Asks, id: string, words: string) =>
  office(nawaina, staff, 'POST', `signals/${id}/warning`, { words });
/** «لا شيء فيها». */
export const closeSignal = (nawaina: TestEnvironment, staff: Asks, id: string, reason = 'عنده سبب مقنع') =>
  office(nawaina, staff, 'POST', `signals/${id}/close`, { reason });

/** The hour is over: the server looks for the patterns at its start, as it does every hour. */
export async function letItLook(nawaina: TestEnvironment): Promise<void> {
  await nawaina.stopServer();
  await nawaina.startServer({ development: true, codes: 'terminal' });
}

// Customers, and phones that were lost ----------------------------------------------------------------------

export const findCustomers = async (nawaina: TestEnvironment, staff: Asks, find: string) =>
  good(await office(nawaina, staff, 'GET', `customers?find=${encodeURIComponent(find)}`))
    .customers as (Json & {
    id: string;
    name: string;
  })[];
export type CustomerFile = Json & {
  id: string;
  name: string;
  rides: number;
  average: number | null;
  discount: number;
  suspension: { reason: string; at: string; by: string | null } | null;
};
export const customerAt = async (nawaina: TestEnvironment, staff: Asks, { id }: Whom) =>
  good(await office(nawaina, staff, 'GET', `customers/${id}`)) as CustomerFile;
export const WHY = 'لم تدفع أجرة رحلتين في كانون الأول.';
export const suspendCustomer = (
  nawaina: TestEnvironment,
  staff: Asks,
  { id }: Whom,
  reason = WHY,
  signalId?: string,
) => office(nawaina, staff, 'POST', `customers/${id}/suspend`, { reason, ...(signalId && { signalId }) });
export const restoreCustomer = (
  nawaina: TestEnvironment,
  staff: Asks,
  { id }: Whom,
  reason = 'دفع ما عليه',
) => office(nawaina, staff, 'POST', `customers/${id}/restore`, { reason });
/** «ضاع هاتفه». */
export const phoneLost = (
  nawaina: TestEnvironment,
  staff: Asks,
  side: 'customer' | 'captain',
  { id }: Whom,
) => office(nawaina, staff, 'POST', `${side}s/${id}/lost-phone`, {});

/** What the customer app reads about a suspension, with the present ride. */
export const suspensionAt = async (nawaina: TestEnvironment, { token }: Phone) =>
  (good(await ask(nawaina, 'GET', 'rides/current', { token })).suspension ?? null) as {
    reason: string;
  } | null;

// Time and places -------------------------------------------------------------------------------------------

/**
 * So much time passes for everything in the database at once. Reads tables and columns from it, so that it knows no
 * table by name but the one whose sessions would end by it: the team stays signed in.
 */
export async function letTheWorldAge(nawaina: TestEnvironment, seconds: number): Promise<void> {
  const columns = await nawaina.query<{ table: string; name: string; type: string }>(`
    select c.table_name as table, c.column_name as name, c.data_type as type
    from information_schema.columns c join information_schema.tables t using (table_schema, table_name)
    where c.table_schema = 'public' and t.table_type = 'BASE TABLE' and c.is_generated = 'NEVER'
      and (c.data_type like 'timestamp%' or c.data_type = 'date')
      and c.table_name not like 'staff%' and c.column_name not in ('birth_date', 'printed_date')`);
  const days = Math.floor(seconds / 86_400);
  const byTable = new Map<string, string[]>();
  for (const { table, name, type } of columns) {
    const earlier = type === 'date' ? `- ${days}` : `- make_interval(secs => ${seconds})`;
    byTable.set(table, [...(byTable.get(table) ?? []), `"${name}" = "${name}" ${earlier}`]);
  }
  const changes = [...byTable].sort().map(([table, sets]) => `update "${table}" set ${sets.join()};`);
  for (let attempt = 1; ; attempt += 1) {
    try {
      await nawaina.query(
        `begin; set local session_replication_role = replica; ${changes.join('\n')} commit;`,
      );
      return;
    } catch (error) {
      // The server may look after something at this moment, and PostgreSQL then ends one of the two.
      if ((error as { code?: string }).code !== '40P01' || attempt === 5) throw error;
    }
  }
}
export const MINUTE = 60;
export const DAY = 86_400;

/** The ways in which PostGIS and JSON write a place down. */
export async function writtenAs(nawaina: TestEnvironment, { longitude, latitude }: Point) {
  const [row] = await nawaina.query<{ hex: string; plain: string }>(
    `select st_setsrid(st_makepoint($1, $2), 4326)::geography::text as hex,
       st_setsrid(st_makepoint($1, $2), 4326)::geometry::text as plain`,
    [longitude, latitude],
  );
  return [row?.hex ?? '', row?.plain ?? '', String(longitude)];
}

/** Where the car was so many seconds ago. `isFaked`: the system of the phone says that a program made it up. */
export const wasAt = (
  nawaina: TestEnvironment,
  { token }: Phone,
  place: Point,
  ago = 0,
  isFaked?: boolean,
) => {
  const now = Date.now();
  return ask(nawaina, 'POST', 'captain/position', {
    token,
    body: {
      ...{ place, accuracy: 8 },
      ...{ takenAt: new Date(now - ago * 1_000).toISOString(), sentAt: new Date(now).toISOString() },
      ...(isFaked !== undefined && { isFaked }),
    },
  });
};
