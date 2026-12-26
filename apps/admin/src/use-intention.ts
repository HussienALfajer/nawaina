import { useRef, useState } from 'react';

/**
 * INV-11: one key for one intention. Sent again because the answer was lost, a request keeps it; when
 * something was typed anew, or the server has answered, it is another intention.
 */
export function useIntention() {
  const last = useRef<{ key: string; about: string }>(undefined);
  return {
    keyFor(about: unknown): string {
      const words = JSON.stringify(about);
      if (last.current?.about !== words) last.current = { key: crypto.randomUUID(), about: words };
      return last.current.key;
    },
    answered() {
      last.current = undefined;
    },
  };
}

/** Two presses can come before the screen shows the first one. `begin` says no to the second. */
export function useBusy() {
  const now = useRef(false);
  const [isBusy, setBusy] = useState(false);
  return {
    isBusy,
    begin(): boolean {
      if (now.current) return false;
      now.current = true;
      setBusy(true);
      return true;
    },
    end() {
      now.current = false;
      setBusy(false);
    },
  };
}
