import { useSyncExternalStore } from 'react';

const CHANGED = 'nawaina-address';

const listen = (changed: () => void) => {
  addEventListener('popstate', changed);
  addEventListener(CHANGED, changed);
  return () => {
    removeEventListener('popstate', changed);
    removeEventListener(CHANGED, changed);
  };
};

/** The page that is open and its filters, as the address says them. */
export const useAddress = (): URL =>
  new URL(
    useSyncExternalStore(listen, () => location.pathname + location.search),
    location.origin,
  );

/** `instead` takes the place of the present page, which the back button then skips. */
export function goTo(address: string, { instead = false } = {}): void {
  if (instead) history.replaceState(null, '', address);
  else history.pushState(null, '', address);
  dispatchEvent(new Event(CHANGED));
}
