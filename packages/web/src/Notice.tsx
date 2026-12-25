import type { ReactNode } from 'react';
import { Icon } from './Icon.tsx';

export type NoticeKind = 'information' | 'success' | 'error';
const ICONS = { information: 'information', success: 'success', error: 'warning' } as const;

/** Says what happened and what to do. A screen reader reads it again whenever it changes. */
export function Notice({ kind, children }: { kind: NoticeKind; children: ReactNode }) {
  return (
    <div className="notice" data-kind={kind}>
      <Icon name={ICONS[kind]} />
      <p role="status">{children}</p>
    </div>
  );
}
