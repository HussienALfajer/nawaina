// What captains, agents and the panel read about cash that two people confirm (S-020). The share of an agent stands in no
// shape of a captain: it is between the agent and us.
import { z } from 'zod';
import type { State } from './handovers.ts';

export const Moment = z.iso.datetime();
export const Money = z.int().describe('In minor units.');
const HandoverState = z
  .enum(['waiting', 'confirmed', 'declined', 'cancelled', 'expired'])
  .describe('Only `confirmed` moved money. `expired`: nobody answered in time.') satisfies z.ZodType<State>;
const Handover = {
  id: z.uuid(),
  state: HandoverState,
  amount: Money,
  createdAt: Moment,
  endsAt: Moment.describe('Until then the other side may answer.'),
  endedAt: Moment.nullable(),
};

const Outdated = z
  .boolean()
  .optional()
  .describe('It was said yes to, and could not be posted: the account had changed while it waited.');

export const RideCommission = z
  .object({
    amount: Money.describe('What is taken. Nothing while it is free.'),
    wouldBe: Money.describe('The same, also while it is free, under the same caps (CAP-12).'),
    isFree: z.boolean(),
    rate: z.int().describe('In hundredths of a percent: 10% is 1000.'),
    limit: z
      .enum(['ride', 'day', 'month'])
      .nullable()
      .describe('The cap that made it less than the rate says, if one did.'),
    cap: Money.nullable().describe('That cap.'),
    left: Money.nullable().describe('What was left until the cap of the day or the month before this ride.'),
    isReturned: z.boolean().optional().describe('It was taken, and given back whole.'),
  })
  .meta({ id: 'RideCommission' });
export type RideCommission = z.infer<typeof RideCommission>;
/** With what a person needs to work it out again by hand (CAP-14). */
export const LineRide = RideCommission.extend({
  id: z.uuid(),
  to: z.string().nullable(),
  price: Money,
}).meta({ id: 'LineRide' });
export type LineRide = z.infer<typeof LineRide>;
export const StandingState = z.enum(['free', 'enough', 'low', 'belowZero', 'paused']);
export const Standing = z
  .object({
    state: StandingState.describe(
      '`free`: nothing is taken at the moment. `paused`: no requests until something is paid in (CAP-17).',
    ),
    covers: z
      .int()
      .nullable()
      .describe('How many rides like the last ones it still pays. Null when a ride costs nothing.'),
    margin: Money.describe('How far below zero requests still come.'),
    freeUntil: Moment.nullable().describe(
      'The first moment at which something is taken again, if it is set.',
    ),
  })
  .meta({ id: 'BalanceStanding' });
export type Standing = z.infer<typeof Standing>;
export const CommissionTerms = z
  .object({
    rate: z.int().describe('In hundredths of a percent: 10% is 1000.'),
    capRide: Money,
    capDay: Money,
    capMonth: Money,
    margin: Money,
  })
  .meta({ id: 'CommissionTerms' });
export type CommissionTerms = z.infer<typeof CommissionTerms>;
export const AnnouncedTerms = z
  .object({ from: Moment, isFree: z.boolean(), terms: CommissionTerms })
  .meta({ id: 'AnnouncedTerms' });
export type AnnouncedTerms = z.infer<typeof AnnouncedTerms>;

export const CaptainMoney = z
  .object({
    balance: Money.describe('Below zero the captain owes.'),
    topUpsOpen: z.boolean(),
    hasBegun: z.boolean().describe('Whether anybody was ever topped up. Before that closed means "not yet".'),
    handover: z
      .object({
        ...Handover,
        kind: z
          .enum(['topUp', 'payout'])
          .optional()
          .describe('`payout`: cash of ours into the hand of the captain. Older servers know only top-ups.'),
        shop: z
          .string()
          .describe('Who took the cash of a top-up. With a payout our office, if it has a name.'),
        by: z.string().nullish().describe('With a payout: the first name of whoever counted the cash.'),
        isOutdated: Outdated,
      })
      .meta({ id: 'CaptainHandover' })
      .nullable()
      .describe('The last one, as long as it waits and for an hour after its end.'),
    standing: Standing.optional().describe('Older servers send none.'),
  })
  .meta({ id: 'CaptainMoney' });
export type CaptainMoney = z.infer<typeof CaptainMoney>;

const LineKind = z
  .enum(['topUp', 'settlement', 'commission', 'correction', 'payout', 'refund', 'discount', 'penalty'])
  .describe('`penalty`: below zero it went on to another captain, whose customer paid it here in cash.');
const line = {
  id: z.string(),
  kind: LineKind,
  amount: Money,
  balanceAfter: Money,
  at: Moment,
  takesBack: z
    .enum(['topUp', 'settlement', 'payout', 'commission', 'refund'])
    .nullish()
    .describe('With a correction: what it takes back whole. Null when somebody wrote an amount.'),
  isTakenBack: z.boolean().optional().describe('A newer line took it back.'),
  reason: z.string().nullish().describe('With a correction or a refund, as somebody of the team wrote it.'),
  handoverId: z.uuid().nullish().describe('Of a top-up, a settlement or a payout.'),
};
const next = z.string().nullable().describe('For `before`, to read on. Null at the end.');
const CapSoFar = z.object({ taken: Money, cap: Money }).meta({ id: 'CapSoFar' });
export const BalanceLine = z
  .object({
    ...line,
    shop: z.string().nullable().describe('Who took the cash of a top-up.'),
    ride: LineRide.nullish().describe('What a commission comes from.'),
    about: z
      .object({
        ride: z.string().describe('Its number, such as N-1041.'),
        rideId: z.uuid(),
        complaint: z.string().nullable().describe('Its number, such as S-207.'),
        complaintId: z.uuid().nullable(),
      })
      .meta({ id: 'LineAbout' })
      .nullish()
      .describe('With `refund`, `discount` and `penalty`: the ride, and the complaint that gave money back.'),
    by: z.string().nullish().describe('The first name of whoever corrected it or gave the cash back.'),
    approvedBy: z.string().nullish().describe('The first name of the second person, where one was needed.'),
  })
  .meta({ id: 'BalanceLine' });
export type BalanceLine = z.infer<typeof BalanceLine>;
export const Balance = z
  .object({
    now: Moment,
    balance: Money,
    lines: z.array(BalanceLine).describe('The newest first.'),
    next,
    standing: Standing.optional(),
    terms: CommissionTerms.optional().describe('What counts now.'),
    announced: z.array(AnnouncedTerms).optional().describe('What comes, the soonest first.'),
    caps: z
      .object({ day: CapSoFar, month: CapSoFar })
      .meta({ id: 'CapsSoFar' })
      .optional()
      .describe('Of the present Syrian day and month, under the terms of now.'),
    free: z
      .object({ rides: z.int(), wouldBe: Money })
      .meta({ id: 'FreeMonth' })
      .nullish()
      .describe('This month, while it is free: the rides, and what they would have cost.'),
    refund: z
      .object({ most: Money.describe('In whole notes of 10 SYP.') })
      .meta({ id: 'Refund' })
      .optional()
      .describe('What was paid in and not used, and so may be given back in cash (CAP-25).'),
  })
  .meta({ id: 'Balance' });
export type Balance = z.infer<typeof Balance>;

export const AgentLine = z
  .object({
    ...line,
    amount: Money.describe(
      'The whole cash of a top-up or a settlement, below zero when that top-up was taken back. For anything else, by how much more the agent owes.',
    ),
    captain: z.string().nullable().describe('Who paid a top-up.'),
    share: Money.nullable().describe(
      'What the agent keeps of a top-up, or lost with it when it was taken back.',
    ),
    shareRate: z.int().nullable().describe('In tenths of a percent.'),
    by: z.string().nullable().describe('Who of the team received a settlement.'),
  })
  .meta({ id: 'AgentLine' });
export type AgentLine = z.infer<typeof AgentLine>;
export const AgentStatement = z
  .object({
    now: Moment,
    balance: Money.describe('What the agent owes. Below zero we owe them.'),
    lines: z.array(AgentLine).describe('The newest first.'),
    days: z
      .array(z.object({ day: z.iso.date(), took: Money, share: Money }).meta({ id: 'AgentDay' }))
      .describe('What was taken on each Syrian day of these lines, the whole day.'),
    next,
  })
  .meta({ id: 'AgentStatement' });
export type AgentStatement = z.infer<typeof AgentStatement>;

export const FoundCaptain = z
  .object({
    id: z.uuid(),
    firstName: z.string(),
    lastName: z.string(),
    vehicleType: z.enum(['taxi', 'private']),
    model: z.string(),
    colour: z.string(),
    plate: z.string(),
  })
  .meta({ id: 'FoundCaptain' });
export const CaptainSearch = z
  .object({ captain: FoundCaptain.nullable().describe('Null when no captain has this number.') })
  .meta({ id: 'CaptainSearch' });
export type CaptainSearch = z.infer<typeof CaptainSearch>;

export const Settlement = z
  .object({ ...Handover, by: z.string().describe('Who of the team wrote it.'), isOutdated: Outdated })
  .meta({ id: 'AgentSettlement' });
export type Settlement = z.infer<typeof Settlement>;
export const Payout = z
  .object({ ...Handover, by: z.string().describe('Who of the team counted the cash.'), isOutdated: Outdated })
  .meta({ id: 'CaptainPayout' });
export type Payout = z.infer<typeof Payout>;
const Hours = {
  opensAt: z.int().describe('A whole hour in Syria.'),
  closesAt: z.int().describe('Up to 24, which is midnight.'),
  closedDay: z.int().nullable().describe('0 is Sunday. Null: open on every day.'),
};
export const AgentHome = z
  .object({
    now: Moment,
    agent: z
      .object({
        id: z.uuid(),
        number: z.string(),
        shop: z.string(),
        address: z.string(),
        phone: z.string(),
        ...Hours,
        share: z.int().describe('What the next top-up leaves them, in tenths of a percent.'),
        isActive: z.boolean(),
      })
      .meta({ id: 'AgentAbout' }),
    owes: Money.describe('Below zero we owe them.'),
    since: z
      .object({ before: Money, took: Money, share: Money })
      .meta({ id: 'AgentSince' })
      .describe('Since the last settlement: what was left then, what they took and what they keep of it.'),
    settleBy: Moment.nullable().describe('Null while less than the smallest note is owed.'),
    isLate: z.boolean(),
    settlementDays: z.int(),
    lastSettledAt: Moment.nullable(),
    topUpMax: Money,
    topUpsOpen: z.boolean(),
    hasBegun: z.boolean(),
    handoverMinutes: z.int(),
    supportPhone: z.string().nullable(),
    topUps: z
      .array(
        z
          .object({ ...Handover, captain: FoundCaptain, share: Money, shareRate: z.int() })
          .meta({ id: 'AgentTopUp' }),
      )
      .describe('Those that wait or ended within the hour, the newest first.'),
    settlement: Settlement.nullable().describe(
      'The last one, as long as it waits and for an hour after its end.',
    ),
  })
  .meta({ id: 'AgentHome' });
export type AgentHome = z.infer<typeof AgentHome>;

export const Shops = z
  .object({
    now: Moment,
    agents: z
      .array(
        z
          .object({
            ...{ id: z.uuid(), shop: z.string(), address: z.string(), ...Hours, phone: z.string() },
            isOffice: z.boolean().optional().describe('An office of ours, where cash is given back too.'),
          })
          .meta({ id: 'Shop' }),
      )
      .describe('Whoever tops up at the moment, as somebody named them. The phone knows who is open.'),
  })
  .meta({ id: 'Shops' });
export type Shops = z.infer<typeof Shops>;
export { Hours };

/** An agent as the team sees it. */
export const PanelAgent = z
  .object({
    id: z.uuid(),
    number: z.string(),
    shop: z.string(),
    phone: z.string(),
    address: z.string(),
    ...Hours,
    share: z.int().describe('What counts for them now, in tenths of a percent.'),
    ownShare: z.int().nullable().describe('Null: they get what everybody gets.'),
    staff: z
      .object({ id: z.uuid(), name: z.string() })
      .meta({ id: 'AgentOffice' })
      .nullable()
      .describe('Whoever takes the cash there, when it is an office of ours.'),
    isActive: z.boolean(),
    version: z.int(),
    owes: Money,
    settleBy: Moment.nullable(),
    isLate: z.boolean(),
    lastSettledAt: Moment.nullable(),
    settlement: Settlement.nullable(),
  })
  .meta({ id: 'PanelAgent' });
export type PanelAgent = z.infer<typeof PanelAgent>;
