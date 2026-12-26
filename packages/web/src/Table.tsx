import type { ReactNode } from 'react';
import { digits } from './amount.ts';

type Column = { title: ReactNode; isAmount?: boolean };
type Props = {
  /** What the table holds, for a screen reader. */
  label: string;
  columns: Column[];
  /** In a column of amounts, a number of minor units. */
  rows: { id: string; cells: (string | number)[] }[];
  total?: (string | number)[];
};

/** For the office. On a narrow screen it scrolls inside its own frame, never the page. */
export function Table({ label, columns, rows, total }: Props) {
  const cells = (values: (string | number)[]) =>
    columns.map(({ isAmount }, at) => {
      const value = values[at];
      return isAmount && typeof value === 'number' ? (
        <td key={at} className="amount">
          {digits(value)}
          {/* The place of the two digits that a whole amount does not show, so that pounds stand under pounds. */}
          {value % 100 === 0 && <span aria-hidden="true">.00</span>}
        </td>
      ) : (
        <td key={at}>{value}</td>
      );
    });
  return (
    // biome-ignore lint/a11y/noNoninteractiveTabindex: the keyboard has to be able to scroll it
    <section className="table-frame" aria-label={label} tabIndex={0}>
      <table>
        <thead>
          <tr>
            {columns.map(({ title, isAmount }, at) => (
              <th key={at} scope="col" className={isAmount ? 'amount' : undefined}>
                {title}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map(({ id, cells: values }) => (
            <tr key={id}>{cells(values)}</tr>
          ))}
        </tbody>
        {total && (
          <tfoot>
            <tr>{cells(total)}</tr>
          </tfoot>
        )}
      </table>
    </section>
  );
}
