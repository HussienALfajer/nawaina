/** Light, dark, or as the device says. Kept on this device, so it works without internet. */
export type LookChoice = 'light' | 'dark' | 'device';

declare global {
  interface Window {
    /** From look-choice.js, which every page has run in its head. */
    nawainaLook: {
      key: string;
      chosen: () => 'light' | 'dark' | undefined;
      wear: (look: 'light' | 'dark' | undefined) => void;
    };
  }
}

export const chosenLook = (): LookChoice => window.nawainaLook.chosen() ?? 'device';

export function chooseLook(choice: LookChoice): void {
  const { key, wear } = window.nawainaLook;
  wear(choice === 'device' ? undefined : choice);
  try {
    if (choice === 'device') localStorage.removeItem(key);
    else localStorage.setItem(key, choice);
  } catch {
    // The browser keeps nothing for this page: the choice holds until it is closed.
  }
}
