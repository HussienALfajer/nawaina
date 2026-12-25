import type { ReactNode } from 'react';
import { Icon } from './Icon.tsx';
import { Noon } from './Noon.tsx';

type Props = {
  children: ReactNode;
  onPress: () => void;
  /** The application is working on it: the noon fills in place of the arrow. Whoever is asked sends once. */
  busy?: boolean;
};

/** The main button, one per screen. */
export function Button({ children, onPress, busy = false }: Props) {
  return (
    // Not `disabled`: that would take the keyboard's place on the page away.
    <button type="button" className="button" aria-disabled={busy} onClick={busy ? undefined : onPress}>
      <span>{children}</span>
      <span className="circle">{busy ? <Noon /> : <Icon name="forward" />}</span>
    </button>
  );
}
