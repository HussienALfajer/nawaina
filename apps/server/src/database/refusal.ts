import pg from 'pg';
import { ProblemError, type RefusalCode } from '../http/problem.ts';

/** The functions of the database refuse with this SQLSTATE and one of our codes as the message. */
const REFUSED = 'NW001';

const STATUS: Record<RefusalCode, number> = {
  validation_failed: 400,
  second_person_required: 403,
  idempotency_key_reused: 409,
  already_reversed: 409,
  not_reversible: 409,
  seats_taken: 409,
  claim_expired: 409,
  transition_refused: 409,
  code_wrong: 401,
  code_expired: 401,
  too_many_tries: 429,
  too_many_messages: 429,
  not_a_captain: 403,
  link_gone: 410,
  signed_out: 401,
  not_allowed: 403,
  outside_service_area: 409,
  no_route: 409,
  quote_expired: 409,
  ride_active: 409,
  offer_gone: 409,
  too_far: 409,
  captain_unreachable: 409,
  orders_paused: 409,
  number_taken: 409,
};

/**
 * What the database refused, in the shape of ADR-0005; everything else as it was. The title names the
 * constraint and no values, because it reaches the caller.
 */
export function asProblem(error: unknown): unknown {
  if (!(error instanceof pg.DatabaseError)) return error;
  if (error.code === REFUSED) {
    const code = error.message as RefusalCode;
    return new ProblemError(STATUS[code], code, error.detail ?? code);
  }
  // Only code that forgot to lock the seats comes here. Its caller still hears the truth.
  if (error.constraint === 'seat_claims_one_owner') {
    return new ProblemError(409, 'seats_taken', 'A seat is already taken');
  }
  // 22 is a value that does not fit its type, 23 a constraint.
  if (/^2[23]/.test(error.code ?? '')) {
    return new ProblemError(400, 'validation_failed', error.constraint ?? 'A value has the wrong form');
  }
  return error;
}
