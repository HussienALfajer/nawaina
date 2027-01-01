// The ledger (ADR-0003): what feature code may post, and what an account has seen. The rules that must
// hold whatever this code does are in the function `post_ledger_entry` of the database.
import { type Kysely, sql, type Transaction } from 'kysely';
import { asProblem } from '../database/refusal.ts';
import type { DB } from '../database/schema.generated.ts';
import { ProblemError } from '../http/problem.ts';

/** An account that belongs to somebody. */
export type OwnedAccount = {
  kind: 'captain_balance' | 'top_up_agent' | 'company_receivable' | 'customer_discount';
  ownerId: string;
};
/** One of Nawaina's own accounts, of which there is one each. */
export type NawainaAccount = {
  kind: 'commission_earned' | 'cash_received' | 'support_cost' | 'agent_shares' | 'lapsed_discounts';
};
export type Account = OwnedAccount | NawainaAccount;

export type EntryKind =
  | ('top_up' | 'commission' | 'settlement' | 'manual_adjustment' | 'reversal' | 'agent_share' | 'payout')
  // The last one is posted by the database alone, when a customer deletes the account (0020).
  | ('discount_granted' | 'discount_used' | 'discount_lapsed')
  | 'penalty_moved';
export type Source = {
  type:
    | 'ride'
    | 'seat_booking'
    | 'top_up'
    | 'settlement'
    | 'support_case'
    | 'payout'
    | 'deletion'
    | 'penalty';
  id: string;
};

/** The key of the request, and which of its entries this is: 1, 2, … (MON-13). */
export type Request = { key: string; position?: number };

/** All amounts are integers of minor units. `occurredAt` is the time of the event, when it was not now. */
export type TopUp = {
  topUpId: string;
  captainId: string;
  agentId: string;
  amount: number;
  occurredAt?: Date;
};
/** What the agent keeps of a top-up, posted beside it. In tenths of a percent, as fixed when it was written (MON-17). */
export type AgentShare = { topUpId: string; agentId: string; base: number; rate: number; occurredAt?: Date };
export type Commission = {
  source: Source & { type: 'ride' | 'seat_booking' };
  payer: OwnedAccount & { kind: 'captain_balance' | 'company_receivable' };
  price: number;
  /** In hundredths of a percent: 10% is 1000. The rate of the moment of the order (MON-5). */
  rate: number;
  /** The caps and what was left under them, in minor units. The smallest is the most that may be taken (CAP-13). */
  limits?: { capRide: number; roomDay: number; roomMonth: number };
  occurredAt?: Date;
};
export type Settlement = {
  settlementId: string;
  agentId: string;
  amount: number;
  supportId: string;
  /** Refused with `more_than_owed` when the agent owes less, by the balance at the moment of posting. */
  onlyWhatIsOwed?: boolean;
  occurredAt?: Date;
};
/** The cash that a captain takes home (CAP-25). */
export type Payout = {
  payoutId: string;
  captainId: string;
  amount: number;
  supportId: string;
  occurredAt?: Date;
};
export type ManualAdjustment = {
  supportCaseId: string;
  account: OwnedAccount;
  /** Above zero is in favour of the owner of the account, below zero against them. */
  amount: number;
  supportId: string;
  approverId?: string;
  reason: string;
  occurredAt?: Date;
};
/** Money that a captain took wrongly becomes the discount of the customer (MON-20). */
export type DiscountGrant = {
  supportCaseId: string;
  captainId: string;
  customerId: string;
  amount: number;
  supportId: string;
  approverId?: string;
  reason: string;
};
/** A ride used it, and its captain got so much less in cash (RIDE-25). */
export type DiscountUse = {
  rideId: string;
  captainId: string;
  customerId: string;
  amount: number;
  occurredAt?: Date;
};
/** A customer paid one captain what they owed another (MON-21). */
export type PenaltyMove = {
  penaltyId: string;
  fromCaptainId: string;
  toCaptainId: string;
  amount: number;
  occurredAt?: Date;
};
export type Reversal = {
  entryId: string;
  source: Source;
  maker: 'system' | { supportId: string };
  approverId?: string;
  reason: string;
  occurredAt?: Date;
};

export type StatementLine = {
  number: number;
  entryId: string;
  kind: EntryKind;
  source: Source;
  reason: string | null;
  /** Both as the owner of the account sees them: a captain's top-up is above zero. */
  amount: number;
  balance: number;
  /** The entry that this line takes back. */
  corrects: string | null;
  occurredAt: Date;
  postedAt: Date;
};

/** A line as the database takes it: above zero a debit, below zero a credit. */
type Line = { account: Account; amount: number };
type Entry = {
  kind: EntryKind;
  source: Source;
  maker: { type: 'system' } | { type: 'support' | 'top_up_agent'; id: string };
  approverId?: string;
  reason?: string;
  usedValues?: Record<string, number>;
  reversesEntryId?: string;
  onlyWhatIsOwed?: boolean;
  occurredAt?: Date;
  lines?: Line[];
};

/** On these a credit is what the owner of the account counts as more. */
export const isCreditAccount = (kind: Account['kind']) =>
  kind === 'captain_balance' ||
  kind === 'commission_earned' ||
  kind === 'customer_discount' ||
  kind === 'lapsed_discounts';
/** Between a line and what is shown, in both directions. Subtracting avoids a zero below zero. */
const shown = (kind: Account['kind'], amount: number) => (isCreditAccount(kind) ? 0 - amount : amount);

/** PostgreSQL sends a bigint as text, and adding two texts joins them. */
export function toAmount(text: string): number {
  const amount = Number(text);
  if (!Number.isSafeInteger(amount)) throw new Error('An amount is too large to calculate with');
  return amount;
}

const refuse = (title: string) => new ProblemError(400, 'validation_failed', title);

function mustBeAmount(name: string, amount: number): void {
  if (!Number.isSafeInteger(amount) || amount <= 0) {
    throw refuse(`${name} must be an integer of minor units above zero`);
  }
}

/*
 * Every function below posts one entry inside the caller's transaction and returns its ID (MON-10); the
 * ID of the first one when the request is repeated.
 *
 * An entry locks the accounts of its owners until the transaction ends. One entry can never wait for
 * another in a circle; a transaction with entries on different people's accounts can. PostgreSQL then
 * ends one of the two with 40P01, nothing of it is saved, and the same request may be sent again.
 */

/** A captain pays cash at an agent, who then holds that much of Nawaina's money. */
export async function postTopUp(
  trx: Transaction<DB>,
  request: Request,
  { topUpId, captainId, agentId, amount, occurredAt }: TopUp,
): Promise<string> {
  mustBeAmount('A top-up', amount);
  return post(trx, request, {
    kind: 'top_up',
    source: { type: 'top_up', id: topUpId },
    maker: { type: 'top_up_agent', id: agentId },
    occurredAt,
    lines: [
      { account: { kind: 'top_up_agent', ownerId: agentId }, amount },
      { account: { kind: 'captain_balance', ownerId: captainId }, amount: -amount },
    ],
  });
}

/** The agent owes less by the share. Returns null when there is none: then nothing is posted. */
export async function postAgentShare(
  trx: Transaction<DB>,
  request: Request,
  { topUpId, agentId, base, rate, occurredAt }: AgentShare,
): Promise<string | null> {
  if (!Number.isInteger(rate) || rate < 0 || rate > 1_000) {
    throw refuse('A share must be an integer of tenths of a percent, 0 to 1000');
  }
  const amount = Number((BigInt(base) * BigInt(rate)) / 1_000n);
  if (amount === 0) {
    await mustBeUnused(trx, request);
    return null;
  }
  return post(trx, request, {
    kind: 'agent_share',
    source: { type: 'top_up', id: topUpId },
    maker: { type: 'system' },
    usedValues: { base, rate },
    occurredAt,
    lines: [
      { account: { kind: 'agent_shares' }, amount },
      { account: { kind: 'top_up_agent', ownerId: agentId }, amount: -amount },
    ],
  });
}

/** Rounded down (MON-4). Returns null when that leaves nothing: then nothing is posted. */
export async function postCommission(
  trx: Transaction<DB>,
  request: Request,
  { source, payer, price, rate, limits, occurredAt }: Commission,
): Promise<string | null> {
  if (!Number.isSafeInteger(price) || price < 0) {
    throw refuse('A price must be an integer of minor units, zero or above');
  }
  if (!Number.isInteger(rate) || rate < 0 || rate > 10_000) {
    throw refuse('A rate must be an integer of hundredths of a percent, 0 to 10000');
  }
  const least = Object.values(limits ?? {});
  if (!least.every((limit) => Number.isSafeInteger(limit) && limit >= 0)) {
    throw refuse('A limit must be an integer of minor units, zero or above');
  }
  const amount = Math.min(Number((BigInt(price) * BigInt(rate)) / 10_000n), ...least);
  if (amount === 0) {
    await mustBeUnused(trx, request);
    return null;
  }
  return post(trx, request, {
    kind: 'commission',
    source,
    maker: { type: 'system' },
    usedValues: { price, rate, ...limits },
    occurredAt,
    lines: [
      { account: payer, amount },
      { account: { kind: 'commission_earned' }, amount: -amount },
    ],
  });
}

/** An agent hands over cash that it collected (MON-16). */
export async function postSettlement(
  trx: Transaction<DB>,
  request: Request,
  { settlementId, agentId, amount, supportId, onlyWhatIsOwed, occurredAt }: Settlement,
): Promise<string> {
  mustBeAmount('A settlement', amount);
  return post(trx, request, {
    kind: 'settlement',
    source: { type: 'settlement', id: settlementId },
    maker: { type: 'support', id: supportId },
    onlyWhatIsOwed,
    occurredAt,
    lines: [
      { account: { kind: 'cash_received' }, amount },
      { account: { kind: 'top_up_agent', ownerId: agentId }, amount: -amount },
    ],
  });
}

/** Refused with `more_than_refundable` when less was paid in and not used, by the lines at the moment of posting. */
export async function postPayout(
  trx: Transaction<DB>,
  request: Request,
  { payoutId, captainId, amount, supportId, occurredAt }: Payout,
): Promise<string> {
  mustBeAmount('A payout', amount);
  return post(trx, request, {
    kind: 'payout',
    source: { type: 'payout', id: payoutId },
    maker: { type: 'support', id: supportId },
    occurredAt,
    lines: [
      { account: { kind: 'captain_balance', ownerId: captainId }, amount },
      { account: { kind: 'cash_received' }, amount: -amount },
    ],
  });
}

/** Above the limit of MON-15 it needs an approver. */
export async function postManualAdjustment(
  trx: Transaction<DB>,
  request: Request,
  { supportCaseId, account, amount, supportId, approverId, reason, occurredAt }: ManualAdjustment,
): Promise<string> {
  mustBeAmount('An adjustment', Math.abs(amount));
  return post(trx, request, {
    kind: 'manual_adjustment',
    source: { type: 'support_case', id: supportCaseId },
    maker: { type: 'support', id: supportId },
    approverId,
    reason,
    occurredAt,
    lines: [
      { account: { kind: 'support_cost' }, amount },
      { account, amount: -amount },
    ],
  });
}

/** Above the limit of MON-15 it needs an approver. */
export async function postDiscountGrant(
  trx: Transaction<DB>,
  request: Request,
  { supportCaseId, captainId, customerId, amount, supportId, approverId, reason }: DiscountGrant,
): Promise<string> {
  mustBeAmount('A discount', amount);
  return post(trx, request, {
    kind: 'discount_granted',
    source: { type: 'support_case', id: supportCaseId },
    maker: { type: 'support', id: supportId },
    approverId,
    reason,
    lines: [
      { account: { kind: 'captain_balance', ownerId: captainId }, amount },
      { account: { kind: 'customer_discount', ownerId: customerId }, amount: -amount },
    ],
  });
}

export async function postDiscountUse(
  trx: Transaction<DB>,
  request: Request,
  { rideId, captainId, customerId, amount, occurredAt }: DiscountUse,
): Promise<string> {
  mustBeAmount('A used discount', amount);
  return post(trx, request, {
    kind: 'discount_used',
    source: { type: 'ride', id: rideId },
    maker: { type: 'system' },
    occurredAt,
    lines: [
      { account: { kind: 'customer_discount', ownerId: customerId }, amount },
      { account: { kind: 'captain_balance', ownerId: captainId }, amount: -amount },
    ],
  });
}

/**
 * Another captain has the cash in hand that this one is owed. Without commission, and only ever once: the penalty is
 * the key (MON-21).
 */
export async function postPenaltyMove(
  trx: Transaction<DB>,
  { penaltyId, fromCaptainId, toCaptainId, amount, occurredAt }: PenaltyMove,
): Promise<string> {
  mustBeAmount('A penalty', amount);
  return post(
    trx,
    { key: penaltyId },
    {
      kind: 'penalty_moved',
      source: { type: 'penalty', id: penaltyId },
      maker: { type: 'system' },
      occurredAt,
      lines: [
        { account: { kind: 'captain_balance', ownerId: fromCaptainId }, amount },
        { account: { kind: 'captain_balance', ownerId: toCaptainId }, amount: -amount },
      ],
    },
  );
}

/** Takes back one entry in full (MON-12). By a person it needs an approver above the limit of MON-15. */
export async function postReversal(
  trx: Transaction<DB>,
  request: Request,
  { entryId, source, maker, approverId, reason, occurredAt }: Reversal,
): Promise<string> {
  return post(trx, request, {
    kind: 'reversal',
    source,
    maker: maker === 'system' ? { type: 'system' } : { type: 'support', id: maker.supportId },
    approverId,
    reason,
    reversesEntryId: entryId,
    occurredAt,
  });
}

async function post(trx: Transaction<DB>, { key, position = 1 }: Request, entry: Entry): Promise<string> {
  const { kind, source, maker, approverId, reason, usedValues = {}, reversesEntryId, occurredAt } = entry;
  const content = JSON.stringify({
    idempotency_key: key,
    position,
    kind,
    source_type: source.type,
    source_id: source.id,
    maker_type: maker.type,
    maker_id: maker.type === 'system' ? null : maker.id,
    approver_id: approverId,
    reason,
    used_values: usedValues,
    reverses_entry_id: reversesEntryId,
    only_what_is_owed: entry.onlyWhatIsOwed,
    occurred_at: occurredAt,
    lines: entry.lines?.map(({ account, amount }) => ({
      kind: account.kind,
      owner_id: 'ownerId' in account ? account.ownerId : null,
      amount,
      currency: 'SYP',
    })),
  });
  try {
    const { rows } = await sql<{ id: string }>`select post_ledger_entry(${content}::jsonb) as id`.execute(
      trx,
    );
    return (rows[0] as { id: string }).id;
  } catch (error) {
    throw asProblem(error);
  }
}

/** A commission of zero leaves no entry, so it has to look for itself whether the key had another use. */
async function mustBeUnused(trx: Transaction<DB>, { key, position = 1 }: Request): Promise<void> {
  const used = await trx
    .selectFrom('ledger_entries')
    .select('id')
    .where('idempotency_key', '=', key)
    .where('position', '=', position)
    .executeTakeFirst();
  if (used) throw new ProblemError(409, 'idempotency_key_reused', 'This key was used for another entry');
}

const isOf = (account: Account) =>
  'ownerId' in account
    ? sql<boolean>`a.kind = ${account.kind} and a.owner_id = ${account.ownerId}`
    : sql<boolean>`a.kind = ${account.kind} and a.owner_id is null`;

/** The balance as the owner of the account sees it. Zero for somebody who never had an entry. */
export async function balanceOf(db: Kysely<DB>, account: Account): Promise<number> {
  const amount =
    'ownerId' in account
      ? sql`select b.amount from ledger_accounts a join ledger_balances b on b.account_id = a.id
            where ${isOf(account)}`
      : sql`select sum(l.amount) from ledger_accounts a join ledger_lines l on l.account_id = a.id
            where ${isOf(account)}`;
  const { rows } = await sql<{ amount: string }>`select coalesce((${amount}), 0) as amount`.execute(db);
  return shown(account.kind, toAmount(rows[0]?.amount ?? '0'));
}

/** Every line of an account in the order of posting, each with the balance after it. */
export async function statementOf(db: Kysely<DB>, account: Account): Promise<StatementLine[]> {
  const { rows } = await sql<{
    number: string;
    entry_id: string;
    kind: EntryKind;
    source_type: Source['type'];
    source_id: string;
    reason: string | null;
    amount: string;
    balance: string;
    reverses_entry_id: string | null;
    occurred_at: Date;
    posted_at: Date;
  }>`
    select l.number, l.entry_id, e.kind, e.source_type, e.source_id, e.reason, l.amount,
      sum(l.amount) over (order by l.number) as balance, e.reverses_entry_id, e.occurred_at, e.posted_at
    from ledger_accounts a
    join ledger_lines l on l.account_id = a.id
    join ledger_entries e on e.id = l.entry_id
    where ${isOf(account)}
    order by l.number`.execute(db);
  return rows.map((row) => ({
    number: toAmount(row.number),
    entryId: row.entry_id,
    kind: row.kind,
    source: { type: row.source_type, id: row.source_id },
    reason: row.reason,
    amount: shown(account.kind, toAmount(row.amount)),
    balance: shown(account.kind, toAmount(row.balance)),
    corrects: row.reverses_entry_id,
    occurredAt: row.occurred_at,
    postedAt: row.posted_at,
  }));
}
