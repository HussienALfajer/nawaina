import pg from 'pg';
import { ProblemError, type RefusalCode } from '../http/problem.ts';

/** The functions of the database refuse with this SQLSTATE, one of our codes as the message and its reason as the hint. */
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
  email_taken: 409,
  permission_changed: 409,
  application_changed: 409,
  application_closed: 409,
  date_not_valid: 409,
  picture_unreadable: 400,
  picture_too_large: 413,
  car_busy: 409,
  suspended: 409,
  appeal_with_owner: 403,
  joining_closed: 403,
  not_an_agent: 403,
  agent_stopped: 403,
  top_ups_closed: 409,
  lookups_used_up: 429,
  too_many_top_ups: 429,
  handover_waiting: 409,
  handover_over: 409,
  amount_not_allowed: 409,
  more_than_owed: 409,
  terms_too_early: 409,
  more_than_refundable: 409,
  own_request: 403,
  correction_closed: 409,
  report_too_late: 409,
  share_over: 404,
  alarm_closed: 409,
  already_followed: 409,
  duty_taken: 409,
  chat_closed: 409,
  rating_closed: 409,
  complaint_closed: 409,
  deletion_blocked: 409,
  complaint_exists: 409,
  discount_in_use: 409,
  signal_closed: 409,
  account_suspended: 403,
  call_running: 409,
  calls_closed: 409,
  cancel_costs_more: 409,
  penalties_open: 409,
  penalty_closed: 409,
  other_kind_of_ride: 409,
  no_captain_near: 409,
};

/**
 * A refusal that a function or a trigger wrote for the caller. The account of a person can go between any two steps of a
 * request, so this one is also understood where nobody waited for it.
 */
export function refusedByDatabase(error: unknown): ProblemError | undefined {
  if (!(error instanceof pg.DatabaseError) || error.code !== REFUSED) return undefined;
  const code = error.message as RefusalCode;
  return new ProblemError(STATUS[code], code, error.detail ?? code, error.hint ? { reason: error.hint } : {});
}

/**
 * What the database refused, in the shape of ADR-0005; everything else as it was. The title names the
 * constraint and no values, because it reaches the caller.
 */
export function asProblem(error: unknown): unknown {
  if (!(error instanceof pg.DatabaseError)) return error;
  const refused = refusedByDatabase(error);
  if (refused) return refused;
  // Only code that forgot to lock the seats comes here. Its caller still hears the truth.
  if (error.constraint === 'seat_claims_one_owner') {
    return new ProblemError(409, 'seats_taken', 'A seat is already taken');
  }
  // Two captains share this car, and the other one is at work (CAP-8).
  if (error.constraint === 'captain_work_one_per_car') {
    return new ProblemError(409, 'car_busy', 'Another captain is at work with this car');
  }
  if (
    error.constraint === 'cash_handovers_one_per_captain' ||
    error.constraint === 'cash_handovers_one_settlement'
  ) {
    return new ProblemError(409, 'handover_waiting', 'Another hand-over still waits for an answer');
  }
  if (
    error.constraint === 'corrections_one_per_handover' ||
    error.constraint === 'corrections_one_per_ride' ||
    error.constraint === 'corrections_one_refund'
  ) {
    return new ProblemError(409, 'transition_refused', 'Somebody takes this back already');
  }
  if (error.constraint === 'agents_number_key') {
    return new ProblemError(409, 'number_taken', 'Another agent has this number');
  }
  if (error.constraint === 'complaints_one_per_side') {
    return new ProblemError(409, 'complaint_exists', 'One complaint of each side for one ride');
  }
  if (error.constraint === 'customer_suspensions_one_open') {
    return new ProblemError(409, 'transition_refused', 'This customer is suspended already');
  }
  if (error.constraint === 'lost_items_one_open') {
    return new ProblemError(409, 'transition_refused', 'This captain is asked already');
  }
  if (error.constraint === 'penalty_objections_pkey') {
    return new ProblemError(409, 'penalty_closed', 'One objection for one penalty', { reason: 'objected' });
  }
  if (error.constraint === 'order_allowances_one_open') {
    return new ProblemError(409, 'transition_refused', 'This customer may order already');
  }
  if (error.constraint === 'duty_hours_once') {
    return new ProblemError(409, 'duty_taken', 'This person is on duty at that time already');
  }
  // 22 is a value that does not fit its type, 23 a constraint.
  if (/^2[23]/.test(error.code ?? '')) {
    return new ProblemError(400, 'validation_failed', error.constraint ?? 'A value has the wrong form');
  }
  return error;
}
