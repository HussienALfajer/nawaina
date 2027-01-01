import type { ComplaintRow, LostItemRow, ObjectionRow } from '@nawaina/api-client';
import { amount, useOnline } from '@nawaina/web';
import type { ReactNode } from 'react';
import { useComplaints } from './complaints.ts';
import type { PersonalPageProps } from './pages.ts';
import {
  type Kind,
  LoadingTable,
  NotOpened,
  NotRefreshed,
  OfflineBar,
  Pill,
  RowLink,
  TableOf,
} from './parts.tsx';
import { counted } from './rides.tsx';
import { Text, type TextId, textOf } from './texts.ts';

const HOUR = 3_600_000;
const MINUTE = 60_000;

/** How long until our word is due, or since when it is broken. */
export function Due({ answerBy, isLate, now }: { answerBy: string; isLate: boolean; now: string }) {
  const left = Math.abs(Date.parse(answerBy) - Date.parse(now));
  const time =
    left < HOUR
      ? counted('minute', Math.max(1, Math.round(left / MINUTE)))
      : counted('hour', Math.round(left / HOUR));
  return (
    <Pill kind={isLate ? 'bad' : 'info'}>
      <Text id={isLate ? 'lateBy' : 'dueIn'} values={{ time }} />
    </Pill>
  );
}

const LOST: Record<LostItemRow['state'], Kind> = {
  ...{ asked: 'info', late: 'bad', found: 'warn', not_found: 'quiet', returned: 'good' },
};
export const LostState = ({ state }: { state: LostItemRow['state'] }) => (
  <Pill kind={LOST[state]}>
    <Text id={`lost_${state}`} />
  </Pill>
);

const ClosedCase = () => (
  <Pill kind="good">
    <Text id="complaintClosed" />
  </Pill>
);

type Row = { id: string; cells: ReactNode[] };
const objectionRow = (one: ObjectionRow, now: string): Row => ({
  id: one.id,
  cells: [
    <RowLink key="what" to={`/complaints/objection/${one.id}`}>
      <b>
        <Text id="objectionTo" values={{ amount: amount(one.amount) }} />
      </b>
      <small>{one.number}</small>
    </RowLink>,
    one.name,
    <bdi key="ride">{one.ride}</bdi>,
    one.state === 'closed' ? <ClosedCase key="due" /> : <Due key="due" {...one} now={now} />,
  ],
});
const complaintRow = (one: ComplaintRow, now: string): Row => ({
  id: one.id,
  cells: [
    <RowLink key="what" to={`/complaints/${one.id}`}>
      <b>
        <Text id={`complaint_${one.kind}`} />
      </b>
      <small>{one.number}</small>
    </RowLink>,
    one.side === 'captain' ? <Text key="who" id="aCaptain" values={{ name: one.name }} /> : one.name,
    <bdi key="ride">{one.ride}</bdi>,
    one.state === 'closed' ? (
      <ClosedCase key="due" />
    ) : (
      <span key="due" className="state-cell">
        <Due {...one} now={now} />
        {one.state === 'waiting' && (
          <small>
            <Text id="waitsForSecondPerson" />
          </small>
        )}
      </span>
    ),
  ],
});
const lostRow = (one: LostItemRow): Row => ({
  id: one.id,
  cells: [
    <RowLink key="what" to={`/complaints/lost/${one.id}`}>
      <b>
        <Text id="forgotSomething" />
      </b>
      <small className="last-words">{one.words}</small>
    </RowLink>,
    one.customer,
    <bdi key="ride">{one.ride}</bdi>,
    <LostState key="due" state={one.state} />,
  ],
});

/** «الشكاوى»: what has no answer yet, whose time ends first on top, and below it what is over (AC-7, AC-10). */
export function ComplaintsPage(_: PersonalPageProps) {
  const { data, at, isLoading, failure, again } = useComplaints();
  const online = useOnline();
  const rows: Row[] = [];
  if (data) {
    const { now, complaints, lostItems, objections } = data;
    // Both have a word of ours that is due, so they stand in one order.
    const cases = [
      ...complaints.map((one) => ({ ...one, row: complaintRow(one, now) })),
      ...objections.map((one) => ({ ...one, row: objectionRow(one, now) })),
    ];
    const byTime = (one: string | null, other: string | null) =>
      Date.parse(one ?? now) - Date.parse(other ?? now);
    const isOver = ({ state }: LostItemRow) => state === 'returned' || state === 'not_found';
    rows.push(
      ...lostItems.filter(({ state }) => state === 'late').map(lostRow),
      ...cases
        .filter(({ state }) => state !== 'closed')
        .sort((one, other) => byTime(one.answerBy, other.answerBy))
        .map(({ row }) => row),
      ...lostItems.filter((one) => one.state !== 'late' && !isOver(one)).map(lostRow),
      ...cases
        .filter(({ state }) => state === 'closed')
        .sort((one, other) => byTime(other.closedAt, one.closedAt))
        .map(({ row }) => row),
      ...lostItems.filter(isOver).map(lostRow),
    );
  }
  return (
    <>
      <OfflineBar at={at} />
      {data ? (
        <>
          <NotRefreshed failure={failure} onRetry={again} />
          <TableOf
            look="cases-table"
            label={textOf('complaintsPage')}
            columns={(['theComplaint', 'from', 'ride', 'due_when'] satisfies TextId[]).map((id) =>
              textOf(id),
            )}
            rows={rows}
            icon="success"
            nothing={<Text id="noComplaints" />}
            nothingWhat={<Text id="noComplaintsWhat" />}
            isLoading={isLoading}
          />
        </>
      ) : failure ? (
        <NotOpened failure={failure} onRetry={again} />
      ) : (
        online && <LoadingTable />
      )}
    </>
  );
}
