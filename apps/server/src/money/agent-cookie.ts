// The secret of an agent's page, where no code of a page can read it (ADR-0005). The panel does the same (staff/gate.ts).
import type { Request, Response } from 'express';

/** The prefix makes the browser refuse it from any other address and without `Secure`. */
const COOKIE = '__Host-nawaina-agent';
/** `Strict`: another page that is open in the same browser sends nothing in the name of the agent. */
const FLAGS = 'Path=/; HttpOnly; Secure; SameSite=Strict';
/** The longest that browsers keep one. The session itself has no end by time, like those of the apps (D-047). */
const KEPT_SECONDS = 400 * 24 * 60 * 60;

export const agentTokenIn = (request: Request): string | undefined => {
  for (const part of (request.headers.cookie ?? '').split(';')) {
    const [name, value] = part.split('=');
    if (name?.trim() === COOKIE) return value?.trim() || undefined;
  }
  return undefined;
};
export const giveAgentCookie = (response: Response, token: string): void => {
  response.setHeader('Set-Cookie', `${COOKIE}=${token}; ${FLAGS}; Max-Age=${KEPT_SECONDS}`);
};
export const takeAgentCookie = (response: Response): void => {
  response.setHeader('Set-Cookie', `${COOKIE}=; ${FLAGS}; Max-Age=0`);
};
