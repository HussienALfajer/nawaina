import { useRef } from 'react';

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
