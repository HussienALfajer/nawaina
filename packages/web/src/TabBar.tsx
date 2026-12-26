import type { ReactNode } from 'react';
import { Icon, type IconName } from './Icon.tsx';

export type Tab<Id extends string> = { id: Id; icon: IconName; word: ReactNode };
type Props<Id extends string> = {
  /** What the bar leads to, for a screen reader. */
  label: string;
  tabs: Tab<Id>[];
  chosen: Id;
  onChoose: (id: Id) => void;
};

export const TabBar = <Id extends string>({ label, tabs, chosen, onChoose }: Props<Id>) => (
  <nav className="tab-bar" aria-label={label}>
    {tabs.map(({ id, icon, word }) => (
      <button
        key={id}
        type="button"
        aria-current={id === chosen ? 'page' : undefined}
        onClick={() => onChoose(id)}
      >
        <Icon name={icon} chosen={id === chosen} />
        <span>{word}</span>
      </button>
    ))}
  </nav>
);
