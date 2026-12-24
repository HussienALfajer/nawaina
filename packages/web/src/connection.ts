import { createConnectionCheck, type NewConnectionCheck } from '@nawaina/api-client';

/** The name an application gives to the server, and the id of its own name in the texts. */
export type WebApplication = Extract<NewConnectionCheck['app'], 'customer-web' | 'office' | 'admin'>;

export const SLOW_AFTER_MS = 3_000;
export const GIVE_UP_AFTER_MS = 15_000;

export type Outcome =
  | { kind: 'saved'; number: number; receivedAt: Date }
  | { kind: 'notReachable' }
  | { kind: 'databaseDown' }
  | { kind: 'unexpected'; code: string };

// `async`, so that a browser that lacks something here is a failed request and not a frozen screen.
const request = async (app: WebApplication, key: string) =>
  createConnectionCheck({
    body: { app },
    headers: { 'Idempotency-Key': key },
    signal: AbortSignal.timeout(GIVE_UP_AFTER_MS),
  });

/** Sends one connection check. Never throws: every way to fail has a text on the screen. */
export async function checkConnection(app: WebApplication, key: string): Promise<Outcome> {
  const { data, error } = await request(app, key).catch((reason: unknown) => ({
    data: undefined,
    error: reason,
  }));

  // A network that asks for a sign-in answers every address with a page of its own, so the shape
  // is looked at and not only the status.
  const receivedAt = new Date(data?.receivedAt ?? Number.NaN);
  if (typeof data?.number === 'number' && !Number.isNaN(receivedAt.getTime())) {
    return { kind: 'saved', number: data.number, receivedAt };
  }
  const { code, requestId } = (typeof error === 'object' && error ? error : {}) as Record<string, unknown>;
  if (code === 'database_unavailable') return { kind: 'databaseDown' };
  // Only our server names the request. Everything else is something between us and it.
  if (typeof requestId === 'string') return { kind: 'unexpected', code: requestId };
  return { kind: 'notReachable' };
}
