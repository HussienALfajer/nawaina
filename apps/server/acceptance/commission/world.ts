// What the acceptance tests of S-021 share: an Azaz with prices, an open office, and captains who pay a commission.
import type { TestEnvironment } from '@nawaina/test-environment';
import { priceIs, setTerms, type Terms } from '@nawaina/test-environment/commission';
import { inLedger, newAgent, setTopUps } from '@nawaina/test-environment/money';
import { newCaptain, newCustomer } from '@nawaina/test-environment/rides';
import { expect } from 'vitest';
import { startRides } from '../rides/world.ts';

export async function startCommission() {
  const rides = await startRides();
  const { nawaina, owner } = rides;
  await setTopUps(nawaina, owner, true);
  await setTerms(nawaina);
  const agent = await newAgent(nawaina, owner);
  return {
    ...rides,
    agent,
    /** Two who have never met: nobody else is at work. */
    both: async () => ({ captain: await newCaptain(nawaina), customer: await newCustomer(nawaina) }),
    price: (price: number) => priceIs(nawaina, owner, price),
    terms: (terms: Partial<Terms> & { isFree?: boolean } = {}) => setTerms(nawaina, terms),
    balanceOf: ({ id }: { id: string }) => inLedger(nawaina, 'captain_balance', id),
    expectSound: () => expectSound(nawaina),
  };
}
export type CommissionWorld = Awaited<ReturnType<typeof startCommission>>;

/** Every entry adds up to zero, and every stored balance equals its lines. */
export async function expectSound(nawaina: TestEnvironment): Promise<void> {
  const wrong = await nawaina.query(`
    select 'entry' as what, entry_id::text as id from ledger_lines group by entry_id
      having sum(amount) <> 0 or count(*) < 2
    union all
    select 'balance', b.account_id::text from ledger_balances b
      left join ledger_lines l on l.account_id = b.account_id
      group by b.account_id, b.amount having b.amount <> coalesce(sum(l.amount), 0)`);
  expect(wrong).toEqual([]);
}
