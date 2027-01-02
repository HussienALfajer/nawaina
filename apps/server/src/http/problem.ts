import { z } from 'zod';

/** ADR-0005 point 4. The applications choose the Arabic text from `code`; `title` is for developers. */
export const Problem = z
  .object({
    type: z.string(),
    title: z.string(),
    status: z.int(),
    code: z.string().describe('A stable word. Treat an unknown one like internal_error.'),
    requestId: z.string(),
    reason: z.string().optional().describe('Which sentence of the code fits, where it has several.'),
    triesLeft: z.int().optional().describe('With code_wrong: how often the person may still try.'),
    waitsUntil: z.iso
      .datetime()
      .optional()
      .describe('With too_many_tries of the staff and of a start code: nothing is looked at before.'),
    rideId: z.uuid().optional().describe('With ride_active: the ride that the customer has already.'),
    costs: z.int().optional().describe('With cancel_costs_more: what it costs now, in minor units.'),
  })
  .meta({ id: 'Problem' });
export type Problem = z.infer<typeof Problem>;

/** What a caller asked for and may not have, or not like this. */
export type RefusalCode =
  | 'validation_failed'
  | 'idempotency_key_reused'
  | 'second_person_required'
  | 'already_reversed'
  | 'not_reversible'
  | 'seats_taken'
  | 'claim_expired'
  | 'transition_refused'
  | 'code_wrong'
  | 'code_expired'
  | 'too_many_tries'
  | 'too_many_messages'
  | 'not_a_captain'
  | 'link_gone'
  | 'signed_out'
  | 'not_allowed'
  | 'outside_service_area'
  | 'no_route'
  | 'quote_expired'
  | 'ride_active'
  | 'offer_gone'
  | 'too_far'
  | 'captain_unreachable'
  | 'orders_paused'
  | 'number_taken'
  | 'email_taken'
  | 'permission_changed'
  | 'application_changed'
  | 'application_closed'
  | 'date_not_valid'
  | 'picture_unreadable'
  | 'picture_too_large'
  | 'car_busy'
  | 'suspended'
  | 'appeal_with_owner'
  | 'joining_closed'
  | 'not_an_agent'
  | 'agent_stopped'
  | 'top_ups_closed'
  | 'lookups_used_up'
  | 'too_many_top_ups'
  | 'handover_waiting'
  | 'handover_over'
  | 'amount_not_allowed'
  | 'more_than_owed'
  | 'terms_too_early'
  | 'more_than_refundable'
  | 'own_request'
  | 'correction_closed'
  | 'report_too_late'
  | 'share_over'
  | 'alarm_closed'
  | 'already_followed'
  | 'duty_taken'
  | 'chat_closed'
  | 'rating_closed'
  | 'complaint_closed'
  | 'deletion_blocked'
  | 'complaint_exists'
  | 'discount_in_use'
  | 'signal_closed'
  | 'account_suspended'
  | 'call_running'
  | 'calls_closed'
  | 'cancel_costs_more'
  | 'penalties_open'
  | 'penalty_closed'
  | 'other_kind_of_ride'
  | 'no_captain_near';
export type ProblemCode = RefusalCode | 'not_found' | 'database_unavailable' | 'internal_error';

export type ProblemDetails = Pick<Problem, 'reason' | 'triesLeft' | 'waitsUntil' | 'rideId' | 'costs'>;

/** A refusal the applications can act on. Anything else that is thrown becomes `internal_error`. */
export class ProblemError extends Error {
  readonly status: number;
  readonly code: ProblemCode;
  readonly details: ProblemDetails;

  constructor(status: number, code: ProblemCode, title: string, details: ProblemDetails = {}) {
    super(title);
    this.status = status;
    this.code = code;
    this.details = details;
  }
}
