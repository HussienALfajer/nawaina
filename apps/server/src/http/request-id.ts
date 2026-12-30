import { randomUUID } from 'node:crypto';
import { Logger } from '@nestjs/common';
import type { NextFunction, Request, Response } from 'express';

const HEADER = 'X-Request-Id';
const logger = new Logger('Request');

export const requestIdOf = (response: Response): string => String(response.getHeader(HEADER));

/** Names every request and writes one line about it: no body, no query, no secret, no address of the caller. */
export function requestId(request: Request, response: Response, next: NextFunction): void {
  const started = performance.now();
  const id = randomUUID();
  const { method } = request;
  // The secret of a shared ride stands in its address, and whoever reads the log must not open it.
  const path = request.path.replace(/(\/shared-rides\/).*/i, '$1…');
  response.setHeader(HEADER, id);
  // No answer of ours is the same for the next person, or for the same one a minute later.
  response.setHeader('Cache-Control', 'no-store');
  response.once('close', () => {
    const answer = response.writableFinished ? response.statusCode : 'the caller left before the answer';
    logger.log({ requestId: id, method, path, answer, ms: Math.round(performance.now() - started) });
  });
  next();
}
