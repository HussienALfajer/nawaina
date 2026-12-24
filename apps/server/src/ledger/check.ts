// MON-14: recomputes every stored balance from the lines, and looks at every entry. Repairs nothing.
import pg from 'pg';
import { isCreditAccount, type OwnedAccount, toAmount } from './ledger.ts';

/** The connection of the server gives up after seconds; a large ledger may take longer. */
const LIMIT_MS = 10 * 60_000;

/** Amounts are minor units as text: a damaged one can be larger than JavaScript calculates exactly. */
export type Difference =
  /** Both as the owner of the account sees them. Null when no balance is stored at all. */
  | { what: 'balance'; account: OwnedAccount; stored: string | null; fromLines: string }
  | { what: 'entry'; entryId: string; sum: string; lines: number };
export type CheckResult = {
  startedAt: Date;
  endedAt: Date;
  accounts: number;
  entries: number;
  differences: Difference[];
};

/** A connection of its own for one check. */
export async function connectForCheck(connectionString: string): Promise<pg.Client> {
  const client = new pg.Client({
    connectionString,
    connectionTimeoutMillis: 4_000,
    statement_timeout: LIMIT_MS,
    query_timeout: LIMIT_MS,
  });
  // The query that is running reports the loss of the database. Without a listener it ends the program.
  client.on('error', () => {});
  await client.connect();
  return client;
}

/** One statement, so that it sees one moment of the database: an entry is there with all of it or not. */
const CHECK = `
  with sums as (
    select account_id, sum(amount) as amount from ledger_lines group by account_id
  ), accounts as (
    select a.kind, a.owner_id, b.amount as stored, coalesce(s.amount, 0) as from_lines
    from ledger_accounts a
    left join ledger_balances b on b.account_id = a.id
    left join sums s on s.account_id = a.id
    where a.owner_id is not null
  ), entries as (
    select e.id, coalesce(sum(l.amount), 0) as sum, count(l.number) as lines
    from ledger_entries e left join ledger_lines l on l.entry_id = e.id
    group by e.id
  )
  select
    (select count(*) from accounts) as accounts,
    (select count(*) from entries) as entries,
    (select coalesce(json_agg(json_build_object(
        'kind', kind, 'ownerId', owner_id, 'stored', stored::text, 'fromLines', from_lines::text)), '[]')
     from accounts where stored is distinct from from_lines) as wrong_balances,
    (select coalesce(json_agg(json_build_object('id', id, 'sum', sum::text, 'lines', lines)), '[]')
     from entries where sum <> 0 or lines < 2) as wrong_entries,
    statement_timestamp() as started_at,
    clock_timestamp() as ended_at`;

const shownExactly = (kind: OwnedAccount['kind'], amount: string) =>
  String(isCreditAccount(kind) ? -BigInt(amount) : BigInt(amount));

export async function checkLedger(client: pg.Client): Promise<CheckResult> {
  const { rows } = await client.query<{
    accounts: string;
    entries: string;
    wrong_balances: (OwnedAccount & { stored: string | null; fromLines: string })[];
    wrong_entries: { id: string; sum: string; lines: number }[];
    started_at: Date;
    ended_at: Date;
  }>(CHECK);
  const [row] = rows;
  if (!row) throw new Error('The check of the ledger returned nothing');
  return {
    startedAt: row.started_at,
    endedAt: row.ended_at,
    accounts: toAmount(row.accounts),
    entries: toAmount(row.entries),
    differences: [
      ...row.wrong_balances.map(
        ({ kind, ownerId, stored, fromLines }): Difference => ({
          what: 'balance',
          account: { kind, ownerId },
          stored: stored === null ? null : shownExactly(kind, stored),
          fromLines: shownExactly(kind, fromLines),
        }),
      ),
      ...row.wrong_entries.map(
        ({ id, sum, lines }): Difference => ({ what: 'entry', entryId: id, sum, lines }),
      ),
    ],
  };
}
