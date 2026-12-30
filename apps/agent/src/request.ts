import type { Problem } from '@nawaina/api-client';
import { type Answer, ask, type Failure, hasFailed, type Sent, useBusy, useIntention } from '@nawaina/web';
import { useState } from 'react';

type Options = { headers: { 'Idempotency-Key': string }; signal: AbortSignal };

/** One request after the other, each with a key of its own (INV-11). What failed is said, and may be sent again. */
export function useSend(onEnded: () => void) {
  const intention = useIntention();
  const { isBusy, begin, end } = useBusy();
  const [failure, setFailure] = useState<Failure>();
  return {
    isBusy,
    failure,
    /** The code of what the server refused. */
    refusal: failure?.problem as Partial<Problem> | undefined,
    forgetFailure: () => setFailure(undefined),
    /** The answer, or nothing when it failed or another request is on its way. `about` is what is asked for. */
    async send<Data>(
      about: unknown,
      make: (options: Options) => Sent<Data>,
    ): Promise<Answer<Data> | undefined> {
      if (!begin()) return undefined;
      setFailure(undefined);
      const headers = { 'Idempotency-Key': intention.keyFor(about) };
      const answer = await ask<Data>((signal) => make({ headers, signal }));
      end();
      if (!hasFailed(answer)) {
        intention.answered();
        return answer;
      }
      if (answer.problem?.code === 'signed_out') onEnded();
      else {
        // A refusal is an answer. What comes next is asked anew.
        if (answer.problem && (answer.problem.status ?? 500) < 500) intention.answered();
        setFailure(answer);
      }
      return answer;
    },
  };
}
