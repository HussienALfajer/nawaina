import type { Transaction } from 'kysely';
import type { DB } from '../database/schema.generated.ts';
import { ProblemError } from '../http/problem.ts';

export type ClaimState = 'held' | 'awaiting_payment' | 'payment_submitted' | 'sold' | 'blocked' | 'allotted';
export type Channel = 'app' | 'counter' | 'phone' | 'device';
/** Whose seat it is. */
export type Holder = { type: 'customer' | 'office' | 'device'; id: string };
/** Who did it. */
export type Maker = { type: 'customer' | 'employee' | 'device'; id: string } | { type: 'system' };
/** Both included: Aleppo to Homs is 1 to 1, the whole line over Homs to Damascus 1 to 2 (COACH-14). */
export type Segments = { first: number; last: number };

/** The key of the request: made once per intention and reused for every retry (ADR-0005 point 3). */
export type Request = { key: string };

export type NewClaim = {
  departureId: string;
  /** The numbers on the real map of this coach (COACH-7). All of them are taken, or none (COACH-6). */
  seats: readonly string[];
  segments: Segments;
  state: ClaimState;
  /** The deadline of `awaiting_payment` or the last moment of `blocked`. A hold gets its end from the setting. */
  until?: Date;
  channel: Channel;
  holder: Holder;
  maker: Maker;
  /** Required for `blocked`. */
  reason?: string;
};
export type Change = {
  claimIds: readonly string[];
  to: ClaimState;
  /** The deadline, when the new state is `awaiting_payment`. */
  until?: Date;
  channel: Channel;
  maker: Maker;
  reason?: string;
};
export type Release = {
  claimIds: readonly string[];
  channel: Channel;
  maker: Maker;
  /** Required when an employee releases. */
  reason?: string;
};

export type SeatClaim = {
  id: string;
  departureId: string;
  seat: string;
  segments: Segments;
  /** A released claim keeps its last state. */
  state: ClaimState;
  channel: Channel;
  holder: Holder;
  /** When the seat is free again, or was. Null while only a person can end the claim. */
  until: Date | null;
  releasedAt: Date | null;
  /** Whether the seat is taken by this claim now, by the clock of the database (COACH-2). */
  isValid: boolean;
};

/** Somebody else has some of the seats. `seats` names them. */
export class SeatsTakenError extends ProblemError {
  readonly seats: string[];

  constructor(seats: string[]) {
    super(409, 'seats_taken', `Already taken: ${seats.join(', ')}`);
    this.seats = seats;
  }
}

const missing = async (): Promise<never> => {
  throw new Error('not built yet');
};

export const claimSeats = (
  _trx: Transaction<DB>,
  _request: Request,
  _claim: NewClaim,
): Promise<SeatClaim[]> => missing();
export const changeClaims = (
  _trx: Transaction<DB>,
  _request: Request,
  _change: Change,
): Promise<SeatClaim[]> => missing();
export const releaseClaims = (
  _trx: Transaction<DB>,
  _request: Request,
  _release: Release,
): Promise<SeatClaim[]> => missing();
