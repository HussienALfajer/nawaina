// S-022: what the acceptance tests of the server, of the panel and of the agent's page share: a captain who reports that
// a customer paid less, and a team that corrects, decides and gives back. Amounts are minor units: 1_000_00 is 1,000 SYP.
import type { TestEnvironment } from '../src/index.ts';
import { good, office } from './captains.ts';
import { say } from './money.ts';
import { ask } from './phones.ts';
import type { Captain } from './rides.ts';
import type { Staff } from './staff.ts';

type Asks = Pick<Staff, 'cookie'>;
type Whose = { id: string };

// What a captain says and reads -----------------------------------------------------------------------------

/** What a captain reads about their own report, in «رحلاتي» and on the receipt. */
export type RideReport = {
  state: 'sent' | 'accepted' | 'refused';
  /** What the customer paid, as the captain says it. */
  amount: number;
  /** The commission that came back with the yes. */
  returned: number;
  words: string | null;
};
export type ListedRide = {
  id: string;
  received: number | null;
  report: RideReport | null;
  commission?: { isReturned?: boolean } | null;
  /** Until when it can still be reported. Null when it cannot any more. */
  reportUntil: string | null;
};
export const report = (
  nawaina: TestEnvironment,
  { token }: Pick<Captain, 'token'>,
  rideId: string,
  amount: number,
  key?: string,
) =>
  ask(nawaina, 'POST', `captain/rides/${rideId}/non-payment`, {
    token,
    body: { amount },
    ...(key && { key }),
  });
export async function listedRide(
  nawaina: TestEnvironment,
  { token }: Pick<Captain, 'token'>,
  rideId: string,
) {
  const { rides } = good<{ rides: ListedRide[] }>(await ask(nawaina, 'GET', 'captain/rides', { token }));
  const found = rides.find(({ id }) => id === rideId);
  if (!found) throw new Error('The captain does not see this ride');
  return found;
}

export type Line = {
  id: string;
  kind: 'topUp' | 'settlement' | 'commission' | 'correction' | 'payout';
  amount: number;
  balanceAfter: number;
  /** With a correction and what was taken back: what the captain reads. */
  reason?: string | null;
  by?: string | null;
  approvedBy?: string | null;
  takesBack?: 'topUp' | 'payout' | 'commission' | 'settlement' | null;
  isTakenBack?: boolean;
  shop?: string | null;
  handoverId?: string | null;
  /** In the panel: why this person cannot take it back alone. */
  needsSecond?: 'limit' | 'captain' | 'agent' | 'share' | null;
};
export type Statement = { balance: number; lines: Line[]; refund?: { most: number } | null };
export const statementOf = async (nawaina: TestEnvironment, { token }: Pick<Captain, 'token'>) =>
  good<Statement>(await ask(nawaina, 'GET', 'captain/balance', { token }));

// What the team does ----------------------------------------------------------------------------------------

export type CorrectionState = 'posted' | 'waiting' | 'refused' | 'withdrawn';
export type Correction = {
  id: string;
  kind: 'amount' | 'topUp' | 'settlement' | 'payout' | 'commission';
  /** In favour of the captain or the agent above zero. */
  amount: number;
  reason: string;
  by: { id: string; name: string };
  captain: { id: string; name: string } | null;
  agent: { id: string; name: string } | null;
};
type What = { captainId: string; amount: number } | { handoverId: string } | { rideId: string };

export const correct = (
  nawaina: TestEnvironment,
  staff: Asks,
  what: What,
  reason = 'خُصم بالخطأ',
  key?: string,
) => office(nawaina, staff, 'POST', 'corrections', { ...what, reason }, key);
/** Asks and says what came of it. */
export const corrected = async (nawaina: TestEnvironment, staff: Asks, what: What, reason?: string) =>
  good<{ id: string; state: CorrectionState }>(await correct(nawaina, staff, what, reason));
export const close = (
  nawaina: TestEnvironment,
  staff: Asks,
  id: string,
  how: 'approve' | 'refuse' | 'withdraw',
  key?: string,
) => office(nawaina, staff, 'POST', `corrections/${id}/${how}`, {}, key);

export type WaitingReport = {
  id: string;
  ride: { id: string; number: string; to: string | null; price: number; received: number } & {
    discount: number;
    cashDue: number;
    waiting: number;
  };
  /** What the captain says the customer paid. */
  amount: number;
  commission: number;
  /** Whether a yes of this person waits for somebody else. */
  needsSecond: boolean;
  captain: { id: string; name: string };
  customer: { firstName: string };
};
export type Decisions = { corrections: Correction[]; reports: WaitingReport[]; limit: number };
export const decisionsOf = async (nawaina: TestEnvironment, staff: Asks) =>
  good<Decisions>(await office(nawaina, staff, 'GET', 'decisions'));
export async function reportOf(
  nawaina: TestEnvironment,
  staff: Asks,
  rideId: string,
): Promise<WaitingReport> {
  const found = (await decisionsOf(nawaina, staff)).reports.find(({ ride }) => ride.id === rideId);
  if (!found) throw new Error('No report on this ride waits for a decision');
  return found;
}
/** «لم يدفع كاملًا» with true, «دفع كاملًا» with the words that the captain reads. */
export const decide = (
  nawaina: TestEnvironment,
  staff: Asks,
  reportId: string,
  said: true | string,
  key?: string,
) =>
  office(
    nawaina,
    staff,
    'POST',
    `non-payments/${reportId}`,
    said === true ? { paidLess: true } : { paidLess: false, words: said },
    key,
  );

export type Payout = { id: string; amount: number; state: string; by: string };
/** What the panel shows about the money of one captain. */
export type CaptainAccount = Statement & {
  refund: { most: number };
  payout: Payout | null;
  /** How much this person may still move on this account today without somebody else. */
  alone: number;
  waiting: Correction[];
};
export const accountOf = async (nawaina: TestEnvironment, staff: Asks, { id }: Whose) =>
  good<CaptainAccount>(await office(nawaina, staff, 'GET', `corrections/captains/${id}/balance`));
export const writePayout = (
  nawaina: TestEnvironment,
  staff: Asks,
  { id }: Whose,
  amount: number,
  key?: string,
) => office(nawaina, staff, 'POST', `captains/${id}/payouts`, { amount }, key);
export async function offerPayout(nawaina: TestEnvironment, staff: Asks, captain: Whose, amount: number) {
  const { payout } = good<{ payout: Payout | null }>(await writePayout(nawaina, staff, captain, amount));
  if (!payout) throw new Error('The new payout is not on the page');
  return payout;
}
export const cancelPayout = (nawaina: TestEnvironment, staff: Asks, id: string) =>
  office(nawaina, staff, 'POST', `payouts/${id}/cancel`, {});
/** Cash from the office into the hand of a captain, who confirms it. */
export async function payOut(nawaina: TestEnvironment, staff: Asks, captain: Captain, amount: number) {
  const written = await offerPayout(nawaina, staff, captain, amount);
  good(await say(nawaina, captain, written.id, 'confirm'));
  return written;
}
