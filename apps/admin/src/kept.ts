import { useState } from 'react';

const kept = new Map<string, unknown>();

/**
 * Like `useState`, and the value is still there when the person comes back from another page of the
 * panel: nobody loses prices they typed. It is gone when the browser closes the panel.
 */
export function useKept<Value>(name: string, initial: Value) {
  const [value, setValue] = useState<Value>(() => (kept.has(name) ? (kept.get(name) as Value) : initial));
  return [
    value,
    /** A function gets what is there at that moment, also after a long request. */
    (next: Value | ((now: Value) => Value)) => {
      const now = kept.has(name) ? (kept.get(name) as Value) : initial;
      const wanted = next instanceof Function ? next(now) : next;
      kept.set(name, wanted);
      setValue(wanted);
    },
  ] as const;
}

/** The next person on this computer does not see it. */
export const forgetKept = () => kept.clear();
