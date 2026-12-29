import { useEffect } from 'react';

const REFUSED = 'nawaina-refused';

/** The server did not allow something that the panel showed: the owner took it away meanwhile (AC-16). */
export const sayRefused = () => dispatchEvent(new Event(REFUSED));

export function useRefused(act: () => void): void {
  useEffect(() => {
    addEventListener(REFUSED, act);
    return () => removeEventListener(REFUSED, act);
  }, [act]);
}
