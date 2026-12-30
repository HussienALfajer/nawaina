import type { Problem } from '@nawaina/api-client';
import type { ReactNode } from 'react';
import { Text } from './Text.tsx';
import { GIVE_UP_AFTER_MS } from './time-limit.ts';

export type Failure = { failed: true; problem?: Partial<Problem> };
export type Answer<Data> = Data | Failure;
export type Sent<Data> = Promise<{ data?: Data; error?: unknown; response?: Response }>;

export const hasFailed = (answer: unknown): answer is Failure =>
  typeof answer === 'object' && answer !== null && 'failed' in answer;

/** Sends one request and gives up like every application. Never throws: each failure has a text. */
export async function ask<Data>(
  send: (signal: AbortSignal) => Sent<Data>,
  giveUpAfter = GIVE_UP_AFTER_MS,
): Promise<Answer<Data>> {
  try {
    const { data, error, response } = await send(AbortSignal.timeout(giveUpAfter));
    // Between us and the server something may answer every address with a page of its own.
    if (response?.ok && response.headers.has('X-Request-Id')) return data as Data;
    const problem = (typeof error === 'object' && error ? error : {}) as Partial<Problem>;
    return { failed: true, ...(typeof problem.requestId === 'string' && { problem }) };
  } catch {
    return { failed: true };
  }
}

/** Whether our server itself failed. Then its log has the reason, and we say so. */
export const isOurMistake = ({ problem }: Failure): boolean =>
  (problem?.status ?? 0) >= 500 && problem?.code !== 'database_unavailable';

/** For a failure that no place on the screen explains better. */
export const failureText = ({ problem }: Failure): ReactNode => {
  if (!problem) return <Text id="notReachable" titled />;
  if (problem.code === 'database_unavailable') return <Text id="databaseDown" titled />;
  return <Text id="unexpected" values={{ code: <span className="code">{problem.requestId}</span> }} titled />;
};
