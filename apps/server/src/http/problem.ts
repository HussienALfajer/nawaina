import { z } from 'zod';

/** ADR-0005 point 4. The applications choose the Arabic text from `code`; `title` is for developers. */
export const Problem = z
  .object({
    type: z.string(),
    title: z.string(),
    status: z.int(),
    code: z.string().describe('A stable word. Treat an unknown one like internal_error.'),
    requestId: z.string(),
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
  | 'transition_refused';
export type ProblemCode = RefusalCode | 'not_found' | 'database_unavailable' | 'internal_error';

/** A refusal the applications can act on. Anything else that is thrown becomes `internal_error`. */
export class ProblemError extends Error {
  readonly status: number;
  readonly code: ProblemCode;

  constructor(status: number, code: ProblemCode, title: string) {
    super(title);
    this.status = status;
    this.code = code;
  }
}
