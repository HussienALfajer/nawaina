// What several pages of the panel need.
import {
  Button,
  Icon,
  type IconName,
  Nothing,
  textOf as sharedTextOf,
  syrianTime,
  useOnline,
} from '@nawaina/web';
import type { ReactNode } from 'react';
import { type Failure, failureText, isOurMistake } from './request.tsx';
import { Text } from './texts.ts';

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

type Table = {
  /** What it holds, for a screen reader. */
  label: string;
  columns: string[];
  rows: { id: string; cells: ReactNode[] }[];
  icon: IconName;
  nothing: ReactNode;
  isLoading: boolean;
};

/**
 * On a phone each row becomes a small card. That takes its meaning as a table away from a screen
 * reader, so the roles are written out.
 */
export const TableOf = ({ label, columns, rows, icon, nothing, isLoading }: Table) =>
  rows.length === 0 ? (
    <div className="card" aria-busy={isLoading}>
      <Nothing picture={<Icon name={icon} />} title={nothing} text="" />
    </div>
  ) : (
    <div className="card table-card" aria-busy={isLoading}>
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
                <td key={columns[at]} role="cell">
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
