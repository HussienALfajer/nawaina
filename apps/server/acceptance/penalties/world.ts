// What the acceptance tests of S-028 share: rides of 160 with an opening amount of 50, a commission of 10%, and a team.
import { costsAre } from '@nawaina/test-environment/penalties';
import { startComplaints } from '../complaints/world.ts';

export async function startPenalties() {
  const world = await startComplaints();
  const { nawaina, owner } = world;
  const costs = (price: number, opening?: number) => costsAre(nawaina, owner, price, opening);
  await costs(160_00);
  return {
    ...world,
    /** What every ride costs from now on, and its penalty. `discount` of the complaints changes both. */
    costs,
    /** So many entries moved this penalty, and what both captains have of it. */
    async movedFor(penaltyId: string) {
      const rows = await nawaina.query<{ entry: string; owner: string; amount: string }>(
        `select e.id::text as entry, a.owner_id::text as owner, (-l.amount)::text as amount
         from ledger_entries e join ledger_lines l on l.entry_id = e.id join ledger_accounts a on a.id = l.account_id
         where e.kind = 'penalty_moved' and e.source_id = $1 order by l.amount`,
        [penaltyId],
      );
      return {
        entries: new Set(rows.map(({ entry }) => entry)).size,
        amounts: rows.map(({ owner: whose, amount }) => [whose, Number(amount)]),
      };
    },
  };
}
export type Penalties = Awaited<ReturnType<typeof startPenalties>>;
