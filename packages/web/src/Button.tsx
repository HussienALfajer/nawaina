import type { ReactNode } from 'react';
import { Icon, type IconName } from './Icon.tsx';
import { Noon, OnTheRoad } from './Noon.tsx';
import { Text } from './Text.tsx';

type Props = {
  children: ReactNode;
  onPress: () => void;
  /** `main` is yellow and stands once on a screen; `onBrand` is the one for a yellow area. */
  kind?: 'main' | 'onBrand' | 'secondary' | 'danger' | 'call' | 'quiet';
  /** What stands in the circle, where the arrow does not say what happens. */
  icon?: IconName;
  /** The application is working on it: the noon fills in place of the arrow. Whoever is asked sends once. */
  busy?: boolean;
  /** What has to be chosen first. The button says it in place of its own words. */
  missing?: ReactNode;
  /** The screen knows that the device has no network. */
  offline?: boolean;
};

export function Button({
  children,
  onPress,
  kind = 'main',
  icon = kind === 'call' ? 'call' : 'forward',
  busy = false,
  missing,
  offline = false,
}: Props) {
  const reason = busy ? undefined : offline ? <Text id="waitsForInternet" /> : missing || undefined;
  return (
    // Not `disabled`: that would take the keyboard's place on the page away.
    <button
      type="button"
      className="button"
      data-kind={kind}
      data-busy={busy}
      aria-disabled={busy || Boolean(reason)}
      onClick={busy || reason ? undefined : onPress}
    >
      <span>{reason ?? children}</span>
      {!reason && (busy || kind !== 'quiet') && (
        <span className="circle">{busy ? <Noon /> : <Icon name={icon} />}</span>
      )}
    </button>
  );
}

/** Takes the place of the pull while a captain is looked for, and is as high at every size of text. */
export const WaitingButton = ({ pull, children }: { pull: ReactNode; children: ReactNode }) => (
  <button type="button" className="button waiting" aria-disabled="true">
    {/* The words of that pull, which nobody sees, hold its height. */}
    <span className="pull-face" aria-hidden="true">
      <Icon name="place" />
      <span className="pull-words">{pull}</span>
    </span>
    <span className="waiting-words">
      <OnTheRoad />
      <span>{children}</span>
    </span>
  </button>
);
