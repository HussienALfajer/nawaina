// What the acceptance tests of S-022 share: rides that cost a commission, and a team of three who correct.
import { drive } from '@nawaina/test-environment/commission';
import { inLedger } from '@nawaina/test-environment/money';
import { changeSetting } from '@nawaina/test-environment/phones';
import { openAccount } from '@nawaina/test-environment/staff';
import { expect } from 'vitest';
import { startCommission } from '../commission/world.ts';

export async function startCorrections() {
  const world = await startCommission();
  const { nawaina } = world;
  const accountant = await openAccount(nawaina, 'accountant', 'دعاء الشامي');
  const support = await openAccount(nawaina, 'support', 'ريم الأحمد');
  // One shop serves all the captains of a file.
  await changeSetting(nawaina, 'agentLookupsPerDay', 1000);
  return {
    ...world,
    accountant,
    support,
    /** A ride for this price, of which the captain entered `received`. */
    async ride(price: number, received = price, both?: Awaited<ReturnType<typeof world.both>>) {
      const two = both ?? (await world.both());
      await world.price(price);
      const { rideId } = await drive(nawaina, two, { received });
      return { ...two, rideId };
    },
    /** What the ledger says of both, counted from its lines and past our code. */
    async expectBooks(
      captain: { id: string },
      agent: { id: string },
      books: { balance: number; owes: number },
    ) {
      expect({
        balance: await inLedger(nawaina, 'captain_balance', captain.id),
        owes: await inLedger(nawaina, 'top_up_agent', agent.id),
      }).toEqual(books);
    },
  };
}
export type Corrections = Awaited<ReturnType<typeof startCorrections>>;

/** How many of these answers did something, and the codes of the others. */
export function countedOf(answers: { status: number; body: Record<string, unknown> }[]) {
  const refused = answers.filter(({ status }) => status >= 300);
  return {
    counted: answers.length - refused.length,
    codes: [...new Set(refused.map(({ body }) => body.code))],
  };
}
