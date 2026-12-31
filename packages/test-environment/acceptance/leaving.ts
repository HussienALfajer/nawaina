// S-027: what the acceptance tests of the server and of the applications share: people who delete their account, and a
// search through everything that is left.
import { randomBytes } from 'node:crypto';
import type { TestEnvironment } from '../src/index.ts';
import { ask, codeFor, enter, KHALED } from './phones.ts';
import { type Customer, good, type Json } from './rides.ts';

type Phone = { token: string };

/** What stands in the way, the first of it. */
export type Blocked = Json & {
  reason: 'ride' | 'alarm' | 'handover' | 'correction' | 'complaint' | 'recent_ride' | 'balance';
  /** From when it works, with `recent_ride`. */
  from?: string | null;
  /** When the last ride of a captain ended, while a customer may still complain about it. */
  rideAt?: string | null;
};
/** What the sheet says before somebody decides. Amounts are minor units. */
export type Leaving = Json & {
  blocked: Blocked | null;
  /** Of a customer: what is lost. */
  discount: number;
  /** Of a captain: what comes back in cash, what does not, and what they owe. */
  refund: number;
  /** Below a whole ten of the own cash. */
  rest: number;
  gifts: number;
  debt: number;
  isSuspended: boolean;
};
export const leavingOf = async (nawaina: TestEnvironment, { token }: Phone) =>
  good(await ask(nawaina, 'GET', 'me/deletion', { token })) as Leaving;
export const deleteAccount = (nawaina: TestEnvironment, { token }: Phone, key?: string) =>
  ask(nawaina, 'POST', 'me/deletion', { token, body: {}, ...(key && { key }) });

/** A new account with this number, or the one that has it. `phoneId`: what its system calls this phone. */
export async function comesBack(
  nawaina: TestEnvironment,
  number: string,
  about: Json = {},
  phoneId?: string,
): Promise<Customer & { isNew: boolean }> {
  const code = await codeFor(nawaina, number);
  const entered = phoneId
    ? await ask(nawaina, 'POST', 'sign-in/sessions', { body: { number, app: 'customer', code, phoneId } })
    : await enter(nawaina, number, code);
  let { token } = good(entered) as { token: string };
  const isNew = entered.body.person === null;
  if (isNew) {
    const body = { ...KHALED, ...about, ...(phoneId && { phoneId }) };
    token = String(good(await ask(nawaina, 'POST', 'me', { body, token })).token);
  }
  const [row] = await nawaina.query<{ id: string }>('select id from customers where number = $1', [number]);
  return { number, token, id: row?.id ?? '', isNew };
}
export const aPhoneId = () => randomBytes(8).toString('hex');

/** Only the numbers of the codes are left out, which stay for two days (D-066), and the streets of the city. */
export async function rowsWith(nawaina: TestEnvironment, words: string[]): Promise<string[]> {
  const tables = await nawaina.query<{ name: string }>(
    `select tablename as name from pg_tables where schemaname = 'public' and tablename not like 'sign_in_%'
       and tablename not in ('spatial_ref_sys', 'landmarks')`,
  );
  const found = [];
  for (const { name } of tables) {
    const rows = await nawaina.query<{ row: string }>(
      `select row from (select to_jsonb(t)::text as row from "${name}" t) as all_rows
       where exists (select from unnest($1::text[]) as word where position(word in row) > 0)`,
      [words],
    );
    found.push(...rows.map(({ row }) => `${name}: ${row.slice(0, 300)}`));
  }
  return found;
}
/** The number as people and programs write it. */
export const waysToWrite = (number: string) => [number.slice(1), `0${number.slice(4)}`, number.slice(4)];

/** The sum of every account of the ledger, by kind and owner. */
export const booksOf = (nawaina: TestEnvironment) =>
  nawaina.query<{ kind: string; owner: string | null; amount: string }>(`
    select a.kind, a.owner_id::text as owner, sum(l.amount)::text as amount
    from ledger_accounts a join ledger_lines l on l.account_id = a.id
    group by a.kind, a.owner_id having sum(l.amount) <> 0 order by 1, 2`);
