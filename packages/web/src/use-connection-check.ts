import { useRef, useState } from 'react';
import { checkConnection, type Outcome, SLOW_AFTER_MS, type WebApplication } from './connection.ts';

export type State = { kind: 'new' } | { kind: 'waiting' } | { kind: 'slow' } | Outcome;
type Check = { state: State; isRetry: boolean; send: () => Promise<void> };

export function useConnectionCheck(app: WebApplication): Check {
  const [state, setState] = useState<State>({ kind: 'new' });
  // What the button offers. It keeps its name while a retry is under way.
  const [isRetry, setIsRetry] = useState(false);
  // INV-11: one key for one intention. A retry after a failure reuses it, because the lost request
  // may have arrived; a success ends the intention.
  const key = useRef<string>(undefined);
  // Two presses can come before React draws the first one.
  const sending = useRef(false);

  const send = async () => {
    if (sending.current) return;
    sending.current = true;
    key.current ??= crypto.randomUUID();
    setState({ kind: 'waiting' });
    const slow = setTimeout(() => setState({ kind: 'slow' }), SLOW_AFTER_MS);
    const outcome = await checkConnection(app, key.current);
    clearTimeout(slow);
    if (outcome.kind === 'saved') key.current = undefined;
    sending.current = false;
    setIsRetry(outcome.kind !== 'saved');
    setState(outcome);
  };

  return { state, isRetry, send };
}
