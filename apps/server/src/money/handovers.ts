// Cash that two people confirm (MON-18). One side writes the amount, the other says yes, and only then something is
// posted, in the same transaction. What must hold whatever this code does stands in 0014.
import { type Kysely, sql, type Transaction } from 'kysely';
import { asProblem } from '../database/refusal.ts';
import type { DB } from '../database/schema.generated.ts';
import { ProblemError } from '../http/problem.ts';
import {
  balanceOf,
  postAgentShare,
  postPayout,
  postSettlement,
  postTopUp,
  toAmount,
} from '../ledger/ledger.ts';
import { lockFor } from '../phone/codes.ts';
import type { Outcome } from '../rides/once.ts';
import { numbersNow, settingAt } from '../settings/settings.ts';
import type { CaptainSearch } from './shapes.ts';

export type State = 'waiting' | 'confirmed' | 'declined' | 'cancelled' | 'expired';
export type Answer = 'confirm' | 'decline';
/** Who asks about a hand-over. It exists for nobody else. */
type Side =
  | { captainId: string }
  | { agentId: string; kind: 'top_up' | 'settlement' }
  | { staffId: string; kind: 'settlement' | 'payout' };

const notFound = (title: string) => new ProblemError(404, 'not_found', title);
const isOver = (state: State) =>
  new ProblemError(409, 'handover_over', 'This hand-over has ended', { reason: state });

const midnight = sql<Date>`date_trunc('day', clock_timestamp(), 'Asia/Damascus')`;

/** Held against a change of the agent until the transaction ends (the order of the locks is in the slice). */
async function activeAgent(trx: Kysely<DB>, agentId: string) {
  const agent = await trx
    .selectFrom('agents')
    .select(['id', 'number', 'own_share', 'is_active'])
    .where('id', '=', agentId)
    .forShare()
    .executeTakeFirstOrThrow();
  if (!agent.is_active) throw new ProblemError(403, 'agent_stopped', 'This agent is stopped');
  return agent;
}
async function mustBeOpen(trx: Kysely<DB>): Promise<void> {
  // Shared: many write at once, and only whoever closes top-ups holds it alone.
  await sql`select pg_advisory_xact_lock_shared(hashtext('setting topUpsOpen'))`.execute(trx);
  if (!(await settingAt(trx, 'topUpsOpen'))) {
    throw new ProblemError(409, 'top_ups_closed', 'Top-ups are closed');
  }
}

/** Turns a number into a name and a plate, so it is written down and limited (CAP-14). */
export async function lookUp(
  trx: Kysely<DB>,
  agentId: string,
  number: string,
): Promise<{ captainId: string | null }> {
  await mustBeOpen(trx);
  const agent = await activeAgent(trx, agentId);
  if (agent.number === number) {
    throw new ProblemError(403, 'not_allowed', 'Nobody tops up their own balance', { reason: 'own_number' });
  }
  await lockFor(trx, 'lookups', agentId);
  const { looks } = await trx
    .selectFrom('agent_lookups')
    .select(sql<number>`count(*)::int`.as('looks'))
    .where('agent_id', '=', agentId)
    .where('looked_at', '>=', midnight)
    .executeTakeFirstOrThrow();
  if (looks >= (await settingAt(trx, 'agentLookupsPerDay'))) {
    throw new ProblemError(429, 'lookups_used_up', 'No more looks today');
  }
  const captain = await trx
    .selectFrom('captains')
    .select('id')
    .where('number', '=', number)
    .executeTakeFirst();
  const captainId = captain?.id ?? null;
  await trx.insertInto('agent_lookups').values({ agent_id: agentId, captain_id: captainId }).execute();
  return { captainId };
}

export async function foundCaptain(db: Kysely<DB>, id: string | null | undefined): Promise<CaptainSearch> {
  if (!id) return { captain: null };
  const row = await db
    .selectFrom('captains')
    .select(['first_name', 'last_name', 'vehicle_type', 'model', 'colour', 'plate'])
    .where('id', '=', id)
    .executeTakeFirst();
  if (!row) return { captain: null };
  return {
    captain: {
      ...{ id, firstName: row.first_name, lastName: row.last_name, model: row.model, colour: row.colour },
      ...{ plate: row.plate, vehicleType: row.vehicle_type as 'taxi' },
    },
  };
}

/** The agent writes how much cash a captain gave them. The share is fixed here (MON-17). */
export async function writeTopUp(
  trx: Kysely<DB>,
  agentId: string,
  { captainId, amount }: { captainId: string; amount: number },
): Promise<string> {
  await mustBeOpen(trx);
  const agent = await activeAgent(trx, agentId);
  const looked = await trx
    .selectFrom('agent_lookups')
    .select('id')
    .where('agent_id', '=', agentId)
    .where('captain_id', '=', captainId)
    .limit(1)
    .executeTakeFirst();
  if (!looked) throw notFound('This agent has not looked for such a captain');
  const { agentShare, topUpMax, unconfirmedTopUpsPerHour } = await numbersNow(
    trx,
    ...(['agentShare', 'topUpMax', 'unconfirmedTopUpsPerHour'] as const),
  );
  if (amount > topUpMax) throw new ProblemError(409, 'amount_not_allowed', 'More than one top-up may be');
  // One question at a time may stand on the phone of a captain. Whoever says no again and again, or is asked and
  // asked anew, is free for other shops after a few.
  const { unconfirmed } = await trx
    .selectFrom('cash_handovers')
    .select(sql<number>`count(*)::int`.as('unconfirmed'))
    .where('captain_id', '=', captainId)
    .where('agent_id', '=', agentId)
    .where(sql<boolean>`created_at > clock_timestamp() - interval '1 hour'`)
    .where(sql<boolean>`handover_state(state, ends_at) not in ('waiting', 'confirmed')`)
    .executeTakeFirstOrThrow();
  if (unconfirmed >= unconfirmedTopUpsPerHour) {
    throw new ProblemError(429, 'too_many_top_ups', 'This captain did not confirm the last ones');
  }
  const { id } = await trx
    .insertInto('cash_handovers')
    .values({
      ...{ kind: 'top_up', captain_id: captainId, agent_id: agentId, amount, written_by: agentId },
      share_rate: agent.own_share ?? agentShare,
    })
    .returning('id')
    .executeTakeFirstOrThrow();
  return id;
}

/** Somebody of the team writes how much cash an agent brought. A stopped agent still brings it. */
export async function writeSettlement(
  trx: Kysely<DB>,
  { agentId, amount, staffId }: { agentId: string; amount: number; staffId: string },
): Promise<string> {
  const agent = await trx
    .selectFrom('agents')
    .select(['id', 'staff_id'])
    .where('id', '=', agentId)
    .forShare()
    .executeTakeFirst();
  if (!agent) throw notFound('No agent has this ID');
  if (agent.staff_id === staffId) {
    throw new ProblemError(403, 'not_allowed', 'Somebody else writes the settlement of this office', {
      reason: 'own_office',
    });
  }
  // Again when it is confirmed, behind the lock of the balance.
  if (amount > (await balanceOf(trx, { kind: 'top_up_agent', ownerId: agentId }))) throw moreThanOwed();
  const { id } = await trx
    .insertInto('cash_handovers')
    .values({ kind: 'settlement', agent_id: agentId, amount, written_by: staffId })
    .returning('id')
    .executeTakeFirstOrThrow();
  return id;
}

/** Somebody of the team counted this much into the hand of a captain, who confirms it (MON-19). */
export async function writePayout(
  trx: Kysely<DB>,
  { captainId, amount, staffId }: { captainId: string; amount: number; staffId: string },
): Promise<string> {
  const captain = await trx
    .selectFrom('captains')
    .select(sql<string>`refundable(id)`.as('most'))
    .where('id', '=', captainId)
    .executeTakeFirst();
  if (!captain) throw notFound('No captain has this ID');
  // Again when it is confirmed, behind the lock of the balance.
  if (amount > toAmount(captain.most)) throw moreThanRefundable();
  const { id } = await trx
    .insertInto('cash_handovers')
    .values({ kind: 'payout', captain_id: captainId, amount, written_by: staffId })
    .returning('id')
    .executeTakeFirstOrThrow();
  return id;
}
const moreThanRefundable = () =>
  new ProblemError(409, 'more_than_refundable', 'Less than this was paid in and not used');
const moreThanOwed = () => new ProblemError(409, 'more_than_owed', 'The agent owes less than this');

/** Locked until the transaction ends, and as it stands at this moment. */
async function held(trx: Kysely<DB>, id: string, side: Side) {
  const mine = trx
    .selectFrom('cash_handovers')
    .where('id', '=', id)
    .$if('captainId' in side, (query) =>
      query
        .where('kind', 'in', ['top_up', 'payout'])
        .where('captain_id', '=', (side as { captainId: string }).captainId),
    )
    .$if('agentId' in side, (query) => {
      const { agentId, kind } = side as { agentId: string; kind: string };
      return query.where('kind', '=', kind).where('agent_id', '=', agentId);
    })
    .$if('staffId' in side, (query) => query.where('kind', '=', (side as { kind: string }).kind));
  const found = await mine.select('agent_id').executeTakeFirst();
  if (!found) throw notFound('Nobody asks you this');
  // The agent before what belongs to them, like everybody.
  if (found.agent_id) {
    await trx.selectFrom('agents').select('id').where('id', '=', found.agent_id).forShare().execute();
  }
  const row = await mine
    .select(['id', 'kind', 'captain_id', 'agent_id', 'amount', 'share_rate', 'written_by'])
    .select(sql<State>`handover_state(state, ends_at)`.as('state'))
    .forUpdate()
    .executeTakeFirstOrThrow();
  if (row.state !== 'waiting') throw isOver(row.state);
  return { ...row, amount: toAmount(row.amount) };
}

async function end(trx: Kysely<DB>, id: string, state: State, by: string): Promise<void> {
  const { state: ended } = await trx
    .updateTable('cash_handovers')
    .set({ state, answered_by: by })
    .where('id', '=', id)
    .returning('state')
    .executeTakeFirstOrThrow();
  if (ended !== state) throw isOver(ended as State);
}

/** The other side says yes or no. The first answer counts, and a yes posts everything with it. */
export async function answer(
  trx: Transaction<DB>,
  id: string,
  side: { captainId: string } | { agentId: string; kind: 'settlement' },
  said: Answer,
): Promise<Outcome> {
  const row = await held(trx, id, side);
  const by = 'captainId' in side ? side.captainId : side.agentId;
  if (said === 'decline') {
    await end(trx, id, 'declined', by);
    return { handoverId: id };
  }
  await sql`savepoint before_the_yes`.execute(trx);
  await end(trx, id, 'confirmed', by);
  const { amount } = row;
  const agentId = row.agent_id as string;
  if (row.kind === 'top_up') {
    const captainId = row.captain_id as string;
    await postTopUp(trx, { key: id }, { topUpId: id, captainId, agentId, amount });
    await postAgentShare(
      trx,
      { key: id, position: 2 },
      { topUpId: id, agentId, base: amount, rate: row.share_rate ?? 0 },
    );
    return { handoverId: id };
  }
  const supportId = row.written_by;
  try {
    if (row.kind === 'payout') {
      const captainId = row.captain_id as string;
      await postPayout(trx, { key: id }, { payoutId: id, captainId, amount, supportId });
    } else {
      const settlement = { settlementId: id, agentId, amount, supportId, onlyWhatIsOwed: true };
      await postSettlement(trx, { key: id }, settlement);
    }
  } catch (error) {
    const code = error instanceof ProblemError ? error.code : undefined;
    if (code !== 'more_than_owed' && code !== 'more_than_refundable') throw error;
    // The debt or the balance fell while it waited. It ends here, so that somebody counts again and writes what is right.
    await sql`rollback to savepoint before_the_yes`.execute(trx);
    await end(trx, id, 'cancelled', by);
    const { status, message: title } = code === 'more_than_owed' ? moreThanOwed() : moreThanRefundable();
    return { handoverId: id, refused: { status, code, title, details: {} } };
  }
  return { handoverId: id };
}

/** Whoever wrote it takes it back, and any colleague a settlement or a payout. */
export async function cancel(
  trx: Kysely<DB>,
  id: string,
  side: { agentId: string; kind: 'top_up' } | { staffId: string; kind: 'settlement' | 'payout' },
) {
  const row = await held(trx, id, side);
  await end(trx, id, 'cancelled', 'staffId' in side ? side.staffId : side.agentId);
  return row;
}

/** In the transaction that stops an agent, or closes top-ups for all of them. */
export const cancelWaitingTopUps = (trx: Kysely<DB>, staffId: string, agentId?: string) =>
  cancelWaiting(trx, staffId, 'top_up', agentId);

/** Another person confirms from now on, and this one was asked of the one before. */
export const cancelWaitingSettlement = (trx: Kysely<DB>, staffId: string, agentId: string) =>
  cancelWaiting(trx, staffId, 'settlement', agentId);

async function cancelWaiting(
  trx: Kysely<DB>,
  staffId: string,
  kind: 'top_up' | 'settlement',
  agentId?: string,
): Promise<void> {
  try {
    await trx
      .updateTable('cash_handovers')
      .set({ state: 'cancelled', answered_by: staffId })
      .where('kind', '=', kind)
      .where('state', '=', 'waiting')
      .$if(agentId !== undefined, (query) => query.where('agent_id', '=', agentId as string))
      .execute();
  } catch (error) {
    throw asProblem(error);
  }
}
