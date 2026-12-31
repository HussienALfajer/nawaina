// What several pages of the panel need.
import {
  Button,
  Icon,
  type IconName,
  Nothing,
  Notice,
  textOf as sharedTextOf,
  syrianTime,
  useOnline,
} from '@nawaina/web';
import { type MouseEvent, type ReactNode, useCallback, useEffect, useId, useState } from 'react';
import { goTo } from './address.ts';
import { type Failure, failureText, isOurMistake } from './request.tsx';
import { Text, type TextId, textOf } from './texts.ts';

/** The first letter of a person, on yellow. Their name stands beside it. */
export const Avatar = ({ name }: { name: string }) => (
  <span className="avatar" aria-hidden="true">
    {[...name][0]}
  </span>
);

/** Above a page: what is seen is old, and since when. */
export const OfflineBar = ({ at }: { at?: Date | undefined }) =>
  useOnline() ? null : (
    <p className="offline-bar" role="status">
      <Icon name="offline" />
      <span>
        {at ? <Text id="offlineSince" values={{ time: syrianTime(at) }} /> : <Text id="offlineNothing" />}
      </span>
    </p>
  );

/** In place of a page that could not be opened. */
export const NotOpened = ({ failure, onRetry }: { failure: Failure; onRetry: () => void }) => (
  <div className="card">
    <Nothing
      picture={<Icon name="warning" />}
      title={<Text id="notOpened" />}
      text={isOurMistake(failure) ? <Text id="ourMistake" /> : failureText(failure)}
    >
      <Button onPress={onRetry}>{sharedTextOf('retry')}</Button>
    </Nothing>
  </div>
);

/** Above a page that is there, when the newest of it did not arrive. */
export const NotRefreshed = ({ failure, onRetry }: { failure: Failure | undefined; onRetry: () => void }) =>
  failure && (
    <div className="not-refreshed">
      <Notice kind="warning">
        <Text id="notRefreshed" />
      </Notice>
      <button type="button" className="small-button plain" onClick={onRetry}>
        {sharedTextOf('retry')}
      </button>
    </div>
  );

type Table = {
  /** What it holds, for a screen reader. */
  label: string;
  columns: string[];
  rows: { id: string; cells: ReactNode[] }[];
  icon: IconName;
  nothing: ReactNode;
  /** What to do then. */
  nothingWhat?: ReactNode;
  isLoading: boolean;
  /** For a table with other columns than time, person and words: its own look. */
  look?: string;
};

/**
 * On a phone each row becomes a small card. That takes its meaning as a table away from a screen
 * reader, so the roles are written out.
 */
export const TableOf = ({ label, columns, rows, icon, nothing, nothingWhat = '', isLoading, look }: Table) =>
  rows.length === 0 ? (
    <div className="card" aria-busy={isLoading}>
      <Nothing picture={<Icon name={icon} />} title={nothing} text={nothingWhat} />
    </div>
  ) : (
    <div className={`card table-card ${look ?? ''}`.trim()} aria-busy={isLoading}>
      {/* biome-ignore-start lint/a11y/noRedundantRoles: lost where the rows are cards */}
      <table role="table" aria-label={label}>
        <thead role="rowgroup">
          <tr role="row">
            {columns.map((title) => (
              <th key={title} role="columnheader" scope="col">
                {title}
              </th>
            ))}
          </tr>
        </thead>
        <tbody role="rowgroup">
          {rows.map(({ id, cells }) => (
            <tr key={id} role="row">
              {cells.map((cell, at) => (
                <td key={columns[at]} role="cell" data-title={columns[at]}>
                  {cell}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
      {/* biome-ignore-end lint/a11y/noRedundantRoles: lost where the rows are cards */}
    </div>
  );

/** A link, so that it opens in another tab too. Its area is the whole row. */
export function RowLink({ to, children }: { to: string; children: ReactNode }) {
  const open = (event: MouseEvent) => {
    if (event.ctrlKey || event.metaKey || event.shiftKey || event.button !== 0) return;
    event.preventDefault();
    goTo(to);
  };
  return (
    <a className="row-link" href={to} onClick={open}>
      {children}
    </a>
  );
}

type Chips<Value extends string> = {
  /** What is chosen here, for a screen reader. */
  label: string;
  choices: { value: Value; words: ReactNode; isOff?: boolean }[];
  chosen: Value | undefined;
  onChoose: (value: Value) => void;
  isOff?: boolean;
};
/** Of a few words one is chosen. They are the browser's own radio buttons, so the arrow keys work. */
export function Chips<Value extends string>({ label, choices, chosen, onChoose, isOff }: Chips<Value>) {
  const name = useId();
  return (
    <div className="chips" role="radiogroup" aria-label={label}>
      {choices.map(({ value, words, isOff: isThisOff }) => (
        <label key={value} className="chip">
          <input
            type="radio"
            name={name}
            checked={value === chosen}
            disabled={isOff || isThisOff}
            onChange={() => onChoose(value)}
          />
          <span>{words}</span>
        </label>
      ))}
    </div>
  );
}

/** A tick with its words. All of it is pressed. */
export const Check = ({
  isOn,
  onChange,
  isOff,
  label,
  children,
}: {
  isOn: boolean;
  onChange: (isOn: boolean) => void;
  isOff?: boolean;
  /** Where no words stand beside it. */
  label?: string;
  children?: ReactNode;
}) => (
  <label className="check">
    <input
      type="checkbox"
      checked={isOn}
      disabled={isOff}
      aria-label={label}
      onChange={(event) => onChange(event.target.checked)}
    />
    <span className="tick">
      <Icon name="check" />
    </span>
    {children && <span>{children}</span>}
  </label>
);

export type Kind = 'good' | 'info' | 'warn' | 'bad' | 'quiet';
/** How something stands, in words and with a mark of its own shape, so that nobody needs the colour. */
export const Pill = ({ kind, children }: { kind: Kind; children: ReactNode }) => (
  <span className="ride-state" data-kind={kind}>
    {children}
  </span>
);

type PhoneNumber = {
  /** Empty when the account was deleted: then there is none to show. */
  hiddenNumber: string;
  /** As soon as the server has shown it. */
  number: string | undefined;
  /** With the place of the hidden one. */
  label: TextId;
  isBusy: boolean;
  onShow: () => void;
};
/** Only its end, until somebody asks for all of it, which the log keeps. */
export function PhoneNumber({ hiddenNumber, number, label, isBusy, onShow }: PhoneNumber) {
  const online = useOnline();
  if (!hiddenNumber) {
    return (
      <Pill kind="quiet">
        <Text id="accountDeleted" />
      </Pill>
    );
  }
  return number ? (
    <a className="shown-number" dir="ltr" href={`tel:${number}`}>
      {number.replace(/^(\+963)(\d{3})(\d{3})(\d{3})$/, '$1 $2 $3 $4')}
    </a>
  ) : (
    <button
      type="button"
      className="hidden-number"
      aria-busy={isBusy}
      disabled={!online}
      aria-label={textOf(label, { number: hiddenNumber })}
      onClick={onShow}
    >
      <bdi dir="ltr">{hiddenNumber}</bdi>
      <Icon name="show" />
    </button>
  );
}

/** The place of cards that are on their way. */
export const LoadingCards = () => (
  <>
    <p className="only-heard" role="status">
      {sharedTextOf('loading')}
    </p>
    <span className="bone coming-card" aria-hidden="true" />
    <span className="bone coming-card high" aria-hidden="true" />
  </>
);

/** How long a short word about what was just saved stays, in milliseconds. */
const SAID_FOR = 5_000;

/** Says over the page that something was saved, or cannot begin now, and leaves by itself. Never for a failure. */
export function useToast() {
  const [said, setSaid] = useState<{ words: ReactNode; isDone: boolean; number: number }>();
  useEffect(() => {
    if (!said) return;
    const timer = setTimeout(() => setSaid(undefined), SAID_FOR);
    return () => clearTimeout(timer);
  }, [said]);
  const say = useCallback(
    (words: ReactNode, isDone = true) =>
      setSaid((last) => ({ words, isDone, number: (last?.number ?? 0) + 1 })),
    [],
  );
  const toast = (
    // Always there, because a screen reader announces only what changes inside it.
    <div className="toast-place" role="status">
      {said && (
        <p className="toast" key={said.number}>
          <Icon name={said.isDone ? 'success' : 'warning'} />
          <span>{said.words}</span>
        </p>
      )}
    </div>
  );
  return { say, toast };
}

/** The place of a table that is on its way. */
export const LoadingTable = () => (
  <div className="card coming">
    <p className="only-heard" role="status">
      {sharedTextOf('loading')}
    </p>
    {[1, 2, 3, 4, 5].map((row) => (
      <div key={row} aria-hidden="true">
        <span className="bone" />
        <span className="bone" />
        <span className="bone" />
      </div>
    ))}
  </div>
);
