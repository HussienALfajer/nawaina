import type { SignalRow } from '@nawaina/api-client';
import { Notice, useOnline } from '@nawaina/web';
import { when } from './money.tsx';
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
import { useSignals } from './signals.ts';
import { Text, type TextId, textOf } from './texts.ts';

const STATES: Record<SignalRow['state'], Kind> = {
  ...{ new: 'warn', asked: 'info', warned: 'info', suspended: 'warn', nothing: 'quiet' },
};
export const SignalState = ({ state }: { state: SignalRow['state'] }) => (
  <Pill kind={STATES[state]}>
    <Text id={`signal_${state}`} />
  </Pill>
);
export const sideOf = (side: SignalRow['person']['side']): TextId =>
  side === 'captain' ? 'captainWrites' : 'passenger';

/** «الإشارات»: what somebody should look at, whatever nobody has decided on top (F081, AC-4). */
export function SignalsPage(_: PersonalPageProps) {
  const { data, at, isLoading, failure, again } = useSignals();
  const online = useOnline();
  return (
    <>
      <OfflineBar at={at} />
      {data ? (
        <>
          <NotRefreshed failure={failure} onRetry={again} />
          {data.signals.length > 0 && (
            <Notice kind="information">
              <Text id="signalIsNoCharge" />
            </Notice>
          )}
          <TableOf
            look="cases-table"
            label={textOf('signalsPage')}
            columns={(['whatWeNoticed', 'who', 'when', 'itsState'] satisfies TextId[]).map((id) =>
              textOf(id),
            )}
            rows={data.signals.map(({ id, number, pattern, person, foundAt, state }) => ({
              id,
              cells: [
                <RowLink key="what" to={`/signals/${id}`}>
                  <b>
                    <Text id={`pattern_${pattern}`} />
                  </b>
                  <small>{number}</small>
                </RowLink>,
                <span key="who" className="signal-who">
                  {person.name}
                  <small>
                    <Text id={sideOf(person.side)} />
                  </small>
                </span>,
                when(foundAt, new Date(data.now)),
                <SignalState key="state" state={state} />,
              ],
            }))}
            icon="success"
            nothing={<Text id="noSignals" />}
            nothingWhat={<Text id="noSignalsWhat" />}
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
