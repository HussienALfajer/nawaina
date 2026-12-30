import { useSyncExternalStore } from 'react';
import { chosenLook } from '../look-choice.ts';

const device = matchMedia('(prefers-color-scheme: dark)');

export const isDarkNow = (): boolean => {
  const chosen = chosenLook();
  return chosen === 'device' ? device.matches : chosen === 'dark';
};

const listen = (changed: () => void) => {
  // Whoever chooses a look writes it on the page (look-choice.js).
  const page = new MutationObserver(changed);
  page.observe(document.documentElement, { attributes: true });
  device.addEventListener('change', changed);
  return () => {
    page.disconnect();
    device.removeEventListener('change', changed);
  };
};

/** For what is drawn by a script. Everything else follows from the variables of the look. */
export const useDark = (): boolean => useSyncExternalStore(listen, isDarkNow);
