import { useOnline } from '@nawaina/web';
import { useCallback, useEffect, useRef, useState } from 'react';
import { ask, type Failure, hasFailed } from './request.tsx';

/** `byItself` when nobody asked for it, which the server does not count as use of the session. */
type Send<Data> = (signal: AbortSignal, byItself: boolean) => ReturnType<Parameters<typeof ask<Data>>[0]>;
export type LastAnswer<Data> = {
  data?: Data;
  /** When it arrived. */
  at?: Date;
  /** What is shown is not what was asked for last. */
  isLoading: boolean;
  /** `data` answers what was asked for before `send` changed. */
  isOfAnother: boolean;
  failure?: Failure;
  again: () => Promise<void>;
};

type State<Data> = Omit<LastAnswer<Data>, 'again' | 'isOfAnother'> & { answers?: Send<Data> };

/**
 * What the server answered last. It stays while the device is offline, and is asked for again when
 * the network returns. `send` changes when something else is wanted.
 * With `every` it is asked for again by itself, that many milliseconds after each answer, while somebody
 * can see the page and nothing else is on its way.
 */
export function useLastAnswer<Data>(
  /** Nothing for whoever may not ask. */
  send: Send<Data> | undefined,
  onEnded: () => void,
  every?: number,
): LastAnswer<Data> {
  const [state, setState] = useState<State<Data>>({ isLoading: true });
  const online = useOnline();
  // Of two requests on their way only the answer of the last one counts.
  const latest = useRef(0);
  const isOnItsWay = useRef(false);

  const askFor = useCallback(
    async (byItself: boolean) => {
      // By itself, it would only throw away the answer that is coming.
      if (!send || (byItself && isOnItsWay.current)) return;
      isOnItsWay.current = true;
      latest.current += 1;
      const mine = latest.current;
      if (!byItself) setState(({ failure: _, ...before }) => ({ ...before, isLoading: true }));
      const answer = await ask<Data>((signal) => send(signal, byItself));
      if (mine !== latest.current) return;
      isOnItsWay.current = false;
      if (!hasFailed(answer)) {
        // The same answer again stays the same thing, so that nothing is drawn anew.
        const isSame = (data: Data | undefined) => JSON.stringify(data) === JSON.stringify(answer);
        setState(({ data }) => ({
          ...{ data: data !== undefined && isSame(data) ? data : answer, at: new Date() },
          ...{ isLoading: false, answers: send },
        }));
      } else if (answer.problem?.code === 'signed_out') onEnded();
      // Offline is said by the bar above the page, and what arrived before is still true.
      else
        setState((before) => ({ ...before, isLoading: false, ...(navigator.onLine && { failure: answer }) }));
    },
    [send, onEnded],
  );
  const load = useCallback(() => askFor(false), [askFor]);

  useEffect(() => {
    if (online) load();
    return () => {
      latest.current += 1;
      isOnItsWay.current = false;
    };
  }, [load, online]);
  useEffect(() => {
    if (!every || !online) return;
    let timer: ReturnType<typeof setTimeout>;
    let isOver = false;
    const later = () => {
      timer = setTimeout(async () => {
        if (document.visibilityState === 'visible') await askFor(true);
        if (!isOver) later();
      }, every);
    };
    // Whoever comes back to the page sees the present at once.
    const seen = () => document.visibilityState === 'visible' && askFor(true);
    document.addEventListener('visibilitychange', seen);
    later();
    return () => {
      isOver = true;
      clearTimeout(timer);
      document.removeEventListener('visibilitychange', seen);
    };
  }, [askFor, online, every]);

  // Without internet nothing is on its way, also when it went in the middle of a request.
  const { answers, ...shown } = state;
  const isOfAnother = state.data !== undefined && answers !== send;
  return { ...shown, isOfAnother, isLoading: state.isLoading && online, again: load };
}
