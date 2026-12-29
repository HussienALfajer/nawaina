import type { Problem } from '@nawaina/api-client';
import { GIVE_UP_AFTER_MS, Text as SharedText } from '@nawaina/web';
import type { ReactNode } from 'react';
import { sayRefused } from './refused.ts';
import { Text } from './texts.ts';

/** Pictures of papers, over a slow line. */
export const GIVE_UP_ON_PICTURES_AFTER_MS = 60_000;

export type Failure = { failed: true; problem?: Partial<Problem> };
type Answer<Data> = Data | Failure;
type Sent<Data> = Promise<{ data?: Data; error?: unknown; response?: Response }>;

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
    if (problem.code === 'not_allowed') sayRefused();
    return { failed: true, ...(typeof problem.requestId === 'string' && { problem }) };
  } catch {
    return { failed: true };
  }
}

/** Whether our server itself failed. Then its log has the reason, and we say so. */
export const isOurMistake = ({ problem }: Failure): boolean =>
  (problem?.status ?? 0) >= 500 && problem?.code !== 'database_unavailable';

/** For a failure that no place on the screen explains better. */
export const failureText = (failure: Failure): ReactNode => {
  const { problem } = failure;
  if (!problem) return <SharedText id="notReachable" titled />;
  if (problem.code === 'picture_too_large') return <Text id="pictureTooLarge" />;
  if (problem.code === 'picture_unreadable') return <Text id="pictureUnreadable" />;
  if (problem.code === 'not_allowed') return <Text id="notAllowedNow" titled />;
  if (problem.code === 'database_unavailable') return <SharedText id="databaseDown" titled />;
  return (
    <SharedText id="unexpected" values={{ code: <span className="code">{problem.requestId}</span> }} titled />
  );
};
