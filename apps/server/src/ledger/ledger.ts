import type { Kysely, Transaction } from 'kysely';
import type { DB } from '../database/schema.generated.ts';

/** An account that belongs to somebody. */
export type OwnedAccount = {
  kind: 'captain_balance' | 'top_up_agent' | 'company_receivable';
  ownerId: string;
};
/** One of Nawaina's own accounts, of which there is one each. */
export type NawainaAccount = { kind: 'commission_earned' | 'cash_received' | 'support_cost' };
export type Account = OwnedAccount | NawainaAccount;

export type EntryKind = 'top_up' | 'commission' | 'settlement' | 'manual_adjustment' | 'reversal';
export type Source = { type: 'ride' | 'seat_booking' | 'top_up' | 'settlement' | 'support_case'; id: string };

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
export type Commission = {
  source: Source & { type: 'ride' | 'seat_booking' };
  payer: OwnedAccount & { kind: 'captain_balance' | 'company_receivable' };
  price: number;
  /** In hundredths of a percent: 10% is 1000. The rate of the moment of the order (MON-5). */
  rate: number;
  occurredAt?: Date;
};
export type Settlement = {
  settlementId: string;
  agentId: string;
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

const missing = async (): Promise<never> => {
  throw new Error('not built yet');
};

/** Each posts one entry inside the caller's transaction and returns its ID (MON-10). */
export const postTopUp = (_trx: Transaction<DB>, _request: Request, _topUp: TopUp): Promise<string> =>
  missing();
/** Returns null when the commission is zero: then nothing is posted. */
export const postCommission = (
  _trx: Transaction<DB>,
  _request: Request,
  _commission: Commission,
): Promise<string | null> => missing();
export const postSettlement = (
  _trx: Transaction<DB>,
  _request: Request,
  _settlement: Settlement,
): Promise<string> => missing();
export const postManualAdjustment = (
  _trx: Transaction<DB>,
  _request: Request,
  _adjustment: ManualAdjustment,
): Promise<string> => missing();
export const postReversal = (
  _trx: Transaction<DB>,
  _request: Request,
  _reversal: Reversal,
): Promise<string> => missing();

export const balanceOf = (_db: Kysely<DB>, _account: Account): Promise<number> => missing();
export const statementOf = (_db: Kysely<DB>, _account: Account): Promise<StatementLine[]> => missing();
