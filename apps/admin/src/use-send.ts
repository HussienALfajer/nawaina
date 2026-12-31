import type { Problem } from '@nawaina/api-client';
import { useBusy, useIntention } from '@nawaina/web';
import { useState } from 'react';
import { ask, type Failure, hasFailed } from './request.tsx';

export type Options = { headers: { 'Idempotency-Key': string }; signal: AbortSignal };
type Send<Data> = (options: Options) => ReturnType<Parameters<typeof ask<Data>>[0]>;

/** One change after the other, each with a key of its own (INV-11). What failed is said, and may be sent again. */
export function useSend(
  onEnded: () => void,
  /** Whether the page itself says it, and in its own way. Then there is no `failure`. */
  isDealtWith?: (problem: Partial<Problem>) => boolean,
) {
  const intention = useIntention();
  const { isBusy, begin, end } = useBusy();
  const [failure, setFailure] = useState<Failure>();
  return {
    isBusy,
    failure,
    /** Something else is typed or chosen, so what was said about the last try is old. */
    forgetFailure: () => setFailure(undefined),
    /**
     * The answer, or nothing when it failed or another one is on its way. `about` is what is asked for.
     * Until `after` has ended, for example until the page has been read again, nothing else is sent.
     */
    async send<Data>(
      about: unknown,
      make: Send<Data>,
      after?: (answer: Data) => Promise<void> | void,
      giveUpAfter?: number,
    ): Promise<Data | undefined> {
      if (!begin()) return undefined;
      setFailure(undefined);
      const headers = { 'Idempotency-Key': intention.keyFor(about) };
      const answer = await ask<Data>((signal) => make({ headers, signal }), giveUpAfter);
      if (!hasFailed(answer)) {
        intention.answered();
        await after?.(answer);
        end();
        return answer;
      }
      end();
      if (answer.problem?.code === 'signed_out') onEnded();
      else if (!(answer.problem && isDealtWith?.(answer.problem))) setFailure(answer);
      return undefined;
    },
  };
}
