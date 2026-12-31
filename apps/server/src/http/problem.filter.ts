import { type ArgumentsHost, Catch, type ExceptionFilter, Logger } from '@nestjs/common';
import type { Response } from 'express';
import { isDatabaseUnavailable } from '../database/is-database-unavailable.ts';
import { refusedByDatabase } from '../database/refusal.ts';
import { type Problem, ProblemError } from './problem.ts';
import { requestIdOf } from './request-id.ts';

@Catch()
export class ProblemFilter implements ExceptionFilter {
  readonly #logger = new Logger('Problem');

  catch(error: unknown, host: ArgumentsHost): void {
    const response = host.switchToHttp().getResponse<Response>();
    const requestId = requestIdOf(response);
    const { status, code, message, details } = asProblem(error);
    if (status >= 500) {
      // Only these fields: a database error also carries the values of the row (ADR-0005 point 5).
      const { name, message: reason, stack } = error instanceof Error ? error : new Error(String(error));
      this.#logger.error({ requestId, code, name, reason, stack });
    }
    if (response.headersSent) return void response.end();
    const problem: Problem = { type: 'about:blank', title: message, status, code, requestId, ...details };
    response.status(status).type('application/problem+json').send(JSON.stringify(problem));
  }
}

function asProblem(error: unknown): ProblemError {
  if (error instanceof ProblemError) return error;
  const refused = refusedByDatabase(error);
  if (refused) return refused;
  if (isDatabaseUnavailable(error)) {
    return new ProblemError(503, 'database_unavailable', 'The database cannot be reached');
  }
  // What NestJS and the body parser refuse: an unknown address, a body that is no JSON.
  const status = error instanceof Error && 'status' in error ? error.status : undefined;
  if (status === 404) return new ProblemError(404, 'not_found', 'Nothing is at this address');
  // Only pictures are ever as large as that.
  if (status === 413) return new ProblemError(413, 'picture_too_large', 'This request is too large');
  if (typeof status === 'number' && status >= 400 && status < 500) {
    return new ProblemError(status, 'validation_failed', (error as Error).message);
  }
  return new ProblemError(500, 'internal_error', 'Unexpected error');
}
