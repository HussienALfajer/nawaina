import type { ReactNode } from 'react';
import { Icon } from './Icon.tsx';

export type NoticeKind = 'information' | 'success' | 'warning' | 'error' | 'offline';
const ICONS = {
  information: 'information',
  success: 'success',
  // Another shape than an error, because the colour alone would not tell them apart.
  warning: 'attention',
  error: 'warning',
  offline: 'offline',
} as const;

type Props = {
  kind: NoticeKind;
  children: ReactNode;
  /** What the person can do about it, underlined below the text. */
  action?: { text: ReactNode; onPress: () => void };
};

/** Says what happened and what to do. A screen reader reads it again whenever it changes. */
export function Notice({ kind, children, action }: Props) {
  return (
    <div className="notice" data-kind={kind}>
      <Icon name={ICONS[kind]} />
      <div>
        <p role="status">{children}</p>
        {action && (
          <button type="button" className="notice-action" onClick={action.onPress}>
            {action.text}
          </button>
        )}
      </div>
    </div>
  );
}
