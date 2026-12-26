import { useOnline } from '@nawaina/web';
import { useCallback, useEffect, useRef, useState } from 'react';
import { ask, type Failure, hasFailed } from './request.tsx';

type Send<Data> = Parameters<typeof ask<Data>>[0];
export type LastAnswer<Data> = {
  data?: Data;
  /** When it arrived. */
  at?: Date;
  /** What is shown is not what was asked for last. */
  isLoading: boolean;
  failure?: Failure;
  again: () => Promise<void>;
};

/**
 * What the server answered last. It stays while the device is offline, and is asked for again when
 * the network returns. `send` changes when something else is wanted.
 */
export function useLastAnswer<Data>(send: Send<Data>, onEnded: () => void): LastAnswer<Data> {
  const [state, setState] = useState<Omit<LastAnswer<Data>, 'again'>>({ isLoading: true });
  const online = useOnline();
  // Of two requests on their way only the answer of the last one counts.
  const latest = useRef(0);

  const load = useCallback(async () => {
    latest.current += 1;
    const mine = latest.current;
    setState(({ failure: _, ...before }) => ({ ...before, isLoading: true }));
    const answer = await ask(send);
    if (mine !== latest.current) return;
    if (!hasFailed(answer)) setState({ data: answer, at: new Date(), isLoading: false });
    else if (answer.problem?.code === 'signed_out') onEnded();
    // Offline is said by the bar above the page, and what arrived before is still true.
    else
      setState((before) => ({ ...before, isLoading: false, ...(navigator.onLine && { failure: answer }) }));
  }, [send, onEnded]);

  useEffect(() => {
    if (online) load();
    return () => {
      latest.current += 1;
    };
  }, [load, online]);

  // Without internet nothing is on its way, also when it went in the middle of a request.
  return { ...state, isLoading: state.isLoading && online, again: load };
}
