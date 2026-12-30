// What the acceptance tests of S-020 share: an open office with an owner and an accountant, and top-ups that are open.
import { startTestEnvironment } from '@nawaina/test-environment';
import { inLedger, setTopUps } from '@nawaina/test-environment/money';
import { withoutSharedLimits } from '@nawaina/test-environment/phones';
import { openAccount } from '@nawaina/test-environment/staff';
import { expect } from 'vitest';

export async function startMoney() {
  const nawaina = await startTestEnvironment({ development: true });
  const owner = await openAccount(nawaina, 'owner', 'سليم');
  const accountant = await openAccount(nawaina, 'accountant', 'دعاء');
  await withoutSharedLimits(nawaina);
  await setTopUps(nawaina, owner, true);
  return {
    nawaina,
    owner,
    accountant,
    /** What the ledger says, counted from its lines and past our code. */
    async expectBooks(
      captain: { id: string },
      agent: { id: string },
      books: { balance: number; owes: number },
    ) {
      const found = {
        balance: await inLedger(nawaina, 'captain_balance', captain.id),
        owes: await inLedger(nawaina, 'top_up_agent', agent.id),
      };
      expect(found).toEqual(books);
    },
    /** Every entry adds up to zero, and every stored balance equals its lines. */
    async expectSound() {
      const wrong = await nawaina.query(`
        select 'entry' as what, entry_id::text as id from ledger_lines group by entry_id
          having sum(amount) <> 0 or count(*) < 2
        union all
        select 'balance', b.account_id::text from ledger_balances b
          left join ledger_lines l on l.account_id = b.account_id
          group by b.account_id, b.amount having b.amount <> coalesce(sum(l.amount), 0)`);
      expect(wrong).toEqual([]);
    },
    close: () => nawaina.close(),
  };
}
export type Money = Awaited<ReturnType<typeof startMoney>>;

/** PostgreSQL's code for what a trigger or a constraint refused. */
export const codeOf = (work: Promise<unknown>) =>
  work.then(
    () => 'nothing refused it',
    (error: { code?: string }) => String(error.code),
  );
