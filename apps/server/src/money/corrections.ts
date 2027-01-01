// How a mistake is put right (F045, MON-12, MON-15): an amount on the balance of a captain, a hand-over that was written
// wrongly, or the commission of a ride. One person may do little alone; above that somebody else says yes. What must hold
// whatever this code does stands in migration 0016.
import { type Kysely, sql, type Transaction } from 'kysely';
import { z } from 'zod';
import { fullName, hidden } from '../captains/shapes.ts';
import type { DB } from '../database/schema.generated.ts';
import { ProblemError } from '../http/problem.ts';
import { postDiscountGrant, postManualAdjustment, postReversal, toAmount } from '../ledger/ledger.ts';
import { lockRide } from '../rides/ride.ts';
import { numberOf, Words } from '../rides/shapes.ts';
import { settingAt } from '../settings/settings.ts';
import { writeLog } from '../staff/audit-log.ts';
import { may } from '../staff/roles.ts';
import type { Person } from '../staff/sessions.ts';
import { Money } from './shapes.ts';

/** What the captain reads beside a commission that came back after a report. */
const PAID_LESS = 'لم يدفع الزبون كاملًا';

const One = z.object({ id: z.uuid(), name: z.string() });
export const CorrectionState = z.enum(['waiting', 'posted', 'refused', 'withdrawn']);
export const Correction = z
  .object({
    id: z.uuid(),
    kind: z
      .enum(['amount', 'topUp', 'settlement', 'payout', 'commission', 'refund', 'refundBack'])
      .describe(
        '`amount`: by hand. `refund`: what a complaint gives back to a customer, and `refundBack` takes that back. Everything else is what is taken back.',
      ),
    amount: Money.describe('Above zero the captain gets it, or the agent owes it again.'),
    reason: z.string(),
    by: One.meta({ id: 'CorrectionBy' }),
    at: z.iso.datetime(),
    captain: One.meta({ id: 'CorrectionCaptain' }).nullable(),
    agent: One.meta({ id: 'CorrectionAgent' }).nullable(),
    ride: z
      .object({ id: z.uuid(), number: z.string() })
      .meta({ id: 'CorrectionRide' })
      .nullable()
      .describe('Whose commission is given back, or about which somebody complained.'),
    handoverId: z.uuid().nullable(),
    complaint: z.object({ id: z.uuid(), number: z.string() }).meta({ id: 'CorrectionComplaint' }).nullable(),
  })
  .meta({ id: 'Correction' });
export type Correction = z.infer<typeof Correction>;

export const Closed = z
  .object({
    id: z.uuid(),
    state: CorrectionState.describe(
      '`waiting`: above what one person does alone, so somebody else says yes.',
    ),
  })
  .meta({ id: 'CorrectionResult' });
export type Closed = z.infer<typeof Closed>;

/** 100,000 SYP: only against a typing error. The second person is what protects. */
const MOST = 100_000_00;
const Reason = Words(200);
export const NewCorrection = z
  .object({
    captainId: z.uuid().optional().describe('With `amount`.'),
    amount: z.int().min(-MOST).max(MOST).optional().describe('In minor units. Below zero it is taken away.'),
    handoverId: z.uuid().optional().describe('A top-up, a settlement or a payout to take back whole.'),
    rideId: z.uuid().optional().describe('A ride with a mark, whose commission is given back.'),
    complaintId: z.uuid().optional().describe('A complaint whose refund was wrong and is taken back.'),
    reason: Reason.describe('The captain and the agent read it.'),
  })
  .refine(({ captainId, amount, handoverId, rideId, complaintId }) => {
    const about = [captainId, handoverId, rideId, complaintId].filter((one) => one !== undefined).length;
    return about === 1 && (captainId === undefined) === !amount;
  }, 'It is about one thing: an amount for a captain, a hand-over, a ride or a complaint')
  .meta({ id: 'NewCorrection' });
export type NewCorrection = z.infer<typeof NewCorrection>;

type Trx = Transaction<DB>;
const by = ({ id }: Person) => ({ staffId: id, channel: 'panel' }) as const;
const notFound = (title: string) => new ProblemError(404, 'not_found', title);

/** Posts at once when one person may do that much, and waits for a second one otherwise. */
export async function ask(trx: Trx, asked: NewCorrection, person: Person): Promise<Closed> {
  return correct(trx, await wanted(trx, asked, person), asked.reason, person);
}

/** Of a complaint of a customer: what they paid more than was due. The database closes the complaint with it (MON-20). */
export async function refund(
  trx: Trx,
  { complaintId, paid, reason }: { complaintId: string; paid: number; reason: string },
  person: Person,
): Promise<Closed> {
  await findComplaint(trx, complaintId);
  return correct(trx, { kind: 'refund', complaint_id: complaintId, confirmed: paid }, reason, person);
}

async function findComplaint(trx: Trx, id: string): Promise<void> {
  const found = await trx.selectFrom('complaints').select('id').where('id', '=', id).executeTakeFirst();
  if (!found) throw notFound('There is no such complaint');
}

async function correct(trx: Trx, about: About, reason: string, person: Person): Promise<Closed> {
  const { id, subject } = await write(trx, about, reason, person);
  const state = await postOrWait(trx, id, person);
  const action = state === 'posted' ? 'correction_made' : 'correction_asked';
  await writeLog(trx, { action, subject, new: { correction: id }, ...by(person) });
  return { id, state };
}

type About =
  | { kind: 'amount'; captain_id: string; amount: number }
  | { kind: 'handover'; handover_id: string }
  | { kind: 'commission'; ride_id: string }
  | { kind: 'refund'; complaint_id: string; confirmed: number }
  | { kind: 'refund_back'; complaint_id: string };

async function wanted(trx: Trx, asked: NewCorrection, person: Person): Promise<About> {
  if (asked.rideId) {
    // The ride first, like everybody (ride.ts). So its report and its correction are decided one after the other.
    await lockRide(trx, asked.rideId);
    const { isMarked } = await trx
      .selectFrom('rides')
      .select(sql<boolean>`cardinality(marks) > 0`.as('isMarked'))
      .where('id', '=', asked.rideId)
      .executeTakeFirstOrThrow();
    // What a captain reported is decided as a report, with a yes or with words.
    if (!isMarked) throw new ProblemError(409, 'transition_refused', 'This ride carries no mark');
    return { kind: 'commission', ride_id: asked.rideId };
  }
  if (asked.complaintId) {
    await findComplaint(trx, asked.complaintId);
    return { kind: 'refund_back', complaint_id: asked.complaintId };
  }
  if (asked.handoverId) {
    const found = await trx
      .selectFrom('cash_handovers')
      .select('id')
      .where('id', '=', asked.handoverId)
      .executeTakeFirst();
    if (!found) throw notFound('There is no such hand-over');
    // It moves cash of ours. Support puts balances right and sees no agent.
    if (!(await may(trx, person.role, 'changeMoney'))) {
      throw new ProblemError(403, 'not_allowed', 'Only whoever changes money takes a hand-over back');
    }
    return { kind: 'handover', handover_id: asked.handoverId };
  }
  const captain = await trx
    .selectFrom('captains')
    .select('id')
    .where('id', '=', asked.captainId as string)
    .executeTakeFirst();
  if (!captain) throw notFound('No captain has this ID');
  return { kind: 'amount', captain_id: captain.id, amount: asked.amount as number };
}

async function write(trx: Trx, about: About, reason: string, person: Person) {
  const { id, captain_id, agent_id } = await trx
    .insertInto('corrections')
    // The database fills in the amount and whose it is, from what is taken back.
    .values({ ...about, amount: 'amount' in about ? about.amount : 0, reason, asked_by: person.id })
    .returning(['id', 'captain_id', 'agent_id'])
    .executeTakeFirstOrThrow();
  return { id, subject: (captain_id ?? agent_id) as string };
}

/** The database knows how much one person has moved today. It refuses, and then this waits. */
async function postOrWait(trx: Trx, id: string, person: Person): Promise<'posted' | 'waiting'> {
  await sql`savepoint before_posting`.execute(trx);
  try {
    await post(trx, id, person.id);
    return 'posted';
  } catch (error) {
    if (!(error instanceof ProblemError) || error.code !== 'second_person_required') throw error;
    await sql`rollback to savepoint before_posting`.execute(trx);
    return 'waiting';
  }
}

/** With an approver when it waited for one. Everything of it in the caller's transaction. */
async function post(trx: Trx, id: string, closedBy: string): Promise<void> {
  const row = await trx
    .updateTable('corrections')
    .set({
      state: 'posted',
      closed_by: closedBy,
      approved_by: sql`nullif(${closedBy}::uuid, asked_by)`,
    })
    .where('id', '=', id)
    .returningAll()
    .executeTakeFirstOrThrow();
  const { reason, approved_by, asked_by: supportId } = row;
  const approver = approved_by ? { approverId: approved_by } : {};
  if (row.kind === 'amount') {
    const account = { kind: 'captain_balance', ownerId: row.captain_id as string } as const;
    const amount = toAmount(row.amount);
    await postManualAdjustment(
      trx,
      { key: id },
      { supportCaseId: id, account, amount, supportId, reason, ...approver },
    );
    return;
  }
  if (row.kind === 'refund') {
    const { customer_id } = await trx
      .selectFrom('complaints')
      .select('customer_id')
      .where('id', '=', row.complaint_id as string)
      .executeTakeFirstOrThrow();
    const people = { captainId: row.captain_id as string, customerId: customer_id };
    const about = { supportCaseId: id, amount: -toAmount(row.amount), supportId, reason };
    await postDiscountGrant(trx, { key: id }, { ...people, ...about, ...approver });
    return;
  }
  const entries = await trx
    .selectFrom('ledger_entries')
    .select('id')
    .where(
      'source_id',
      '=',
      row.handover_id ?? row.ride_id ?? (await refundOf(trx, row.complaint_id as string)),
    )
    // What a discount brought the captain stays with them.
    .where('kind', '<>', 'discount_used')
    .orderBy('position')
    .execute();
  const source = { type: 'support_case', id } as const;
  for (const [index, entry] of entries.entries()) {
    await postReversal(
      trx,
      { key: id, position: index + 1 },
      { entryId: entry.id, source, maker: { supportId }, reason, ...approver },
    );
  }
}

/** The correction under which this complaint gave something back. */
async function refundOf(trx: Trx, complaintId: string): Promise<string> {
  const { id } = await trx
    .selectFrom('corrections')
    .select('id')
    .where('complaint_id', '=', complaintId)
    .where('kind', '=', 'refund')
    .where('state', '=', 'posted')
    .executeTakeFirstOrThrow();
  return id;
}

/** The ride before the correction, and the correction as it stands behind its lock. */
async function held(trx: Trx, id: string) {
  const found = await trx.selectFrom('corrections').select('ride_id').where('id', '=', id).executeTakeFirst();
  if (!found) throw notFound('There is no such correction');
  if (found.ride_id) await lockRide(trx, found.ride_id);
  return trx.selectFrom('corrections').selectAll().where('id', '=', id).forUpdate().executeTakeFirstOrThrow();
}
type Held = Awaited<ReturnType<typeof held>>;
const mustWait = ({ state }: Held) => {
  if (state !== 'waiting') {
    throw new ProblemError(409, 'correction_closed', 'This correction was closed', { reason: state });
  }
};
const subjectOf = ({ captain_id, agent_id }: Held) => (captain_id ?? agent_id) as string;

/** Never by whoever asked, whatever their role (MON-15). Who that is follows from the session. */
export async function decide(
  trx: Trx,
  id: string,
  said: 'approve' | 'refuse',
  person: Person,
): Promise<Closed> {
  const row = await held(trx, id);
  if (row.asked_by === person.id) {
    throw new ProblemError(403, 'own_request', 'Somebody else decides what you asked for');
  }
  mustWait(row);
  if (said === 'approve') await post(trx, id, person.id);
  else await end(trx, id, 'refused', person.id);
  const action = said === 'approve' ? 'correction_approved' : 'correction_refused';
  await writeLog(trx, { action, subject: subjectOf(row), new: { correction: id }, ...by(person) });
  return { id, state: said === 'approve' ? 'posted' : 'refused' };
}

export async function withdraw(trx: Trx, id: string, person: Person): Promise<Closed> {
  const row = await held(trx, id);
  if (row.asked_by !== person.id) {
    throw new ProblemError(403, 'not_allowed', 'Only whoever asked takes it back');
  }
  mustWait(row);
  await end(trx, id, 'withdrawn', person.id);
  const written = { action: 'correction_withdrawn', subject: subjectOf(row) } as const;
  await writeLog(trx, { ...written, new: { correction: id }, ...by(person) });
  return { id, state: 'withdrawn' };
}

const end = (trx: Trx, id: string, state: 'refused' | 'withdrawn', closedBy: string) =>
  trx.updateTable('corrections').set({ state, closed_by: closedBy }).where('id', '=', id).execute();

// The report of a captain (F012) ---------------------------------------------------------------------------

/** What the customer paid, as the captain says it. The ride and the receipt stay (MON-12). */
export async function report(
  trx: Trx,
  { rideId, captainId, amount }: { rideId: string; captainId: string; amount: number },
): Promise<void> {
  await lockRide(trx, rideId, { captain: captainId });
  await trx
    .insertInto('non_payment_reports')
    .values({ ride_id: rideId, captain_id: captainId, amount })
    .execute();
}

export const Decision = z
  .discriminatedUnion('paidLess', [
    z.object({ paidLess: z.literal(true) }),
    z.object({ paidLess: z.literal(false), words: Words(300).describe('What the captain reads.') }),
  ])
  .meta({ id: 'NonPaymentDecision' });
export type Decision = z.infer<typeof Decision>;
export const Decided = z
  .object({
    state: z
      .enum(['accepted', 'waiting', 'refused'])
      .describe('`waiting`: the commission is above what one person gives back alone.'),
  })
  .meta({ id: 'NonPaymentResult' });
export type Decided = z.infer<typeof Decided>;

/** After somebody has asked the customer. */
export async function decideReport(
  trx: Trx,
  id: string,
  decision: Decision,
  person: Person,
): Promise<Decided> {
  const found = await trx
    .selectFrom('non_payment_reports')
    .select(['ride_id', 'captain_id'])
    .where('id', '=', id)
    .executeTakeFirst();
  if (!found) throw notFound('There is no such report');
  await lockRide(trx, found.ride_id);
  const { state } = await trx
    .selectFrom('non_payment_reports')
    .select('state')
    .where('id', '=', id)
    .forUpdate()
    .executeTakeFirstOrThrow();
  if (state !== 'sent') throw new ProblemError(409, 'transition_refused', 'This report was decided');
  const change = (set: {
    state: string;
    words?: string;
    decided_by?: string | null;
    correction_id?: string;
  }) => trx.updateTable('non_payment_reports').set(set).where('id', '=', id).execute();
  const log = (action: 'report_accepted' | 'report_refused') =>
    writeLog(trx, { action, subject: found.captain_id, new: { report: id }, ...by(person) });

  if (!decision.paidLess) {
    await change({ state: 'refused', words: decision.words, decided_by: person.id });
    await log('report_refused');
    return { state: 'refused' };
  }
  const { rows } = await sql<{ entry: string | null }>`
    select commission_entry_of(${found.ride_id}) as entry`.execute(trx);
  // Nothing was taken, or somebody gave it back on the page of the ride.
  if (!rows[0]?.entry) {
    await change({ state: 'accepted', decided_by: person.id });
    await log('report_accepted');
    return { state: 'accepted' };
  }
  const other = await trx
    .selectFrom('corrections')
    .select('id')
    .where('ride_id', '=', found.ride_id)
    .where('state', '=', 'waiting')
    .executeTakeFirst();
  await sql`savepoint before_the_yes`.execute(trx);
  // The same commission. Whichever is posted closes the other.
  if (other) await end(trx, other.id, 'withdrawn', person.id);
  const mine = await write(trx, { kind: 'commission', ride_id: found.ride_id }, PAID_LESS, person);
  // The report is accepted with it, by a trigger.
  if ((await postOrWait(trx, mine.id, person)) === 'posted') {
    await log('report_accepted');
    if (other) {
      const closed = { action: 'correction_withdrawn', subject: found.captain_id } as const;
      await writeLog(trx, { ...closed, new: { correction: other.id }, ...by(person) });
    }
    return { state: 'accepted' };
  }
  // It waits for the second person, or together with the one that waits already.
  if (other) await sql`rollback to savepoint before_the_yes`.execute(trx);
  const waiting = other?.id ?? mine.id;
  await change({ state: 'waiting', correction_id: waiting });
  const written = { action: 'correction_asked', subject: found.captain_id } as const;
  await writeLog(trx, { ...written, new: { correction: waiting }, ...by(person) });
  return { state: 'waiting' };
}

// «تنتظر قرارك» -------------------------------------------------------------------------------------------

const WaitingReport = z
  .object({
    id: z.uuid(),
    at: z.iso.datetime(),
    ride: z
      .object({
        id: z.uuid(),
        number: z.string(),
        to: z.string().nullable(),
        price: Money,
        discount: Money.describe('What the ride used of a discount.'),
        waiting: Money.describe('What the price holds for the minutes that the captain waited.'),
        cashDue: Money.describe('The price less the discount: what the amount is compared with.'),
        received: Money.describe('What the captain confirmed when the ride ended.'),
      })
      .meta({ id: 'ReportedRide' }),
    amount: Money.describe('What the customer paid, as the captain says now.'),
    commission: Money.describe('What comes back with a yes.'),
    needsSecond: z.boolean().describe('Whether a yes of this person waits for somebody else.'),
    captain: One.meta({ id: 'ReportingCaptain' }),
    customer: z.object({ firstName: z.string(), hiddenNumber: z.string() }).meta({ id: 'ReportedCustomer' }),
  })
  .meta({ id: 'WaitingReport' });
export const Decisions = z
  .object({
    corrections: z.array(Correction).describe('The oldest first.'),
    refused: z.array(Correction).describe('What this person asked for and somebody refused within a day.'),
    reports: z.array(WaitingReport).describe('The oldest first.'),
    limit: Money.describe('What one person moves alone on one account in a Syrian day.'),
  })
  .meta({ id: 'Decisions' });
export type Decisions = z.infer<typeof Decisions>;

/** Those that wait: all of them, or of one account. Or what somebody asked for in vain since yesterday. */
export async function waitingCorrections(
  db: Kysely<DB>,
  about: { captainId?: string; agentId?: string; withoutAgents?: boolean; refusedTo?: string } = {},
): Promise<Correction[]> {
  const rows = await db
    .selectFrom('corrections as c')
    .innerJoin('staff as s', 's.id', 'c.asked_by')
    .leftJoin('captains as k', 'k.id', 'c.captain_id')
    .leftJoin('agents as g', 'g.id', 'c.agent_id')
    .leftJoin('cash_handovers as h', 'h.id', 'c.handover_id')
    .leftJoin('complaints as x', 'x.id', 'c.complaint_id')
    .leftJoin('rides as r', (join) => join.on('r.id', '=', sql<string>`coalesce(c.ride_id, x.ride_id)`))
    .select(['c.id', 'c.kind', 'c.amount', 'c.reason', 'c.asked_at', 'c.asked_by', 's.name'])
    .select(['c.captain_id', 'k.first_name', 'k.last_name', 'c.agent_id', 'g.shop', 'h.kind as handed'])
    .select(['c.handover_id', 'r.id as ride_id', 'r.number', 'c.complaint_id', 'x.number as complaint'])
    .where('c.state', '=', about.refusedTo ? 'refused' : 'waiting')
    .$if(about.refusedTo !== undefined, (query) =>
      query
        .where('c.asked_by', '=', about.refusedTo as string)
        .where('c.closed_at', '>', sql<Date>`clock_timestamp() - interval '1 day'`),
    )
    .$if(about.captainId !== undefined, (query) =>
      query.where('c.captain_id', '=', about.captainId as string),
    )
    .$if(about.agentId !== undefined, (query) => query.where('c.agent_id', '=', about.agentId as string))
    // Without settlements, and without the shop of a top-up.
    .$if(about.withoutAgents === true, (query) => query.where('c.captain_id', 'is not', null))
    .orderBy('c.asked_at')
    .execute();
  return rows.map((row) => ({
    ...{ id: row.id, kind: KIND[(row.handed ?? row.kind) as keyof typeof KIND] ?? (row.kind as 'amount') },
    ...{ amount: toAmount(row.amount), reason: row.reason, at: row.asked_at.toISOString() },
    by: { id: row.asked_by, name: row.name },
    captain: row.captain_id ? { id: row.captain_id, name: fullName(row.first_name, row.last_name) } : null,
    agent: row.agent_id && !about.withoutAgents ? { id: row.agent_id, name: row.shop ?? '' } : null,
    ride: row.ride_id ? { id: row.ride_id, number: numberOf(row.number ?? '') } : null,
    handoverId: row.handover_id,
    complaint: row.complaint_id ? { id: row.complaint_id, number: `S-${row.complaint}` } : null,
  }));
}
const KIND = {
  ...({ top_up: 'topUp', settlement: 'settlement', payout: 'payout', refund_back: 'refundBack' } as const),
};

export async function decisions(db: Kysely<DB>, person: Person): Promise<Decisions> {
  const seesAgents = await may(db, person.role, 'readMoney');
  const [corrections, refused, reports, limit] = await Promise.all([
    waitingCorrections(db, { withoutAgents: !seesAgents }),
    waitingCorrections(db, { withoutAgents: !seesAgents, refusedTo: person.id }),
    db
      .selectFrom('non_payment_reports as n')
      .innerJoin('rides as r', 'r.id', 'n.ride_id')
      .innerJoin('captains as k', 'k.id', 'n.captain_id')
      .innerJoin('customers as c', 'c.id', 'r.customer_id')
      .select(['n.id', 'n.reported_at', 'n.amount', 'r.id as ride_id', 'r.number', 'r.to_name', 'r.received'])
      .select(['k.id as captain_id', 'k.first_name', 'k.last_name', 'c.first_name as customer'])
      .select(sql<string>`right(c.number, 3)`.as('ends'))
      .select([
        sql<string>`price_of(r.id)`.as('price'),
        // Without the penalties: a report is about the ride alone.
        sql<string>`ride_cash(r.id)`.as('due'),
        sql<string>`price_of(r.id) - fare_now(r.id)`.as('waiting'),
        sql<string>`coalesce((select m.amount from ride_commissions m
          where m.ride_id = r.id and commission_entry_of(r.id) is not null), 0)`.as('commission'),
        sql<string>`left_alone('captain_balance', k.id, ${person.id})`.as('alone'),
      ])
      .where('n.state', '=', 'sent')
      .orderBy('n.reported_at')
      .execute(),
    settingAt(db, 'manualEntryLimit'),
  ]);
  return {
    ...{ corrections, refused },
    reports: reports.map((row) => ({
      ...{ id: row.id, at: row.reported_at.toISOString(), amount: toAmount(row.amount) },
      ride: {
        ...{ id: row.ride_id, number: numberOf(row.number), to: row.to_name, price: toAmount(row.price) },
        ...{ cashDue: toAmount(row.due), discount: toAmount(row.price) - toAmount(row.due) },
        waiting: toAmount(row.waiting),
        received: toAmount(row.received ?? '0'),
      },
      commission: toAmount(row.commission),
      needsSecond: toAmount(row.commission) > toAmount(row.alone),
      captain: { id: row.captain_id, name: fullName(row.first_name, row.last_name) },
      customer: { firstName: row.customer, hiddenNumber: hidden(row.ends) },
    })),
    limit,
  };
}
