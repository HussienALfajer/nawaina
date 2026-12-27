import { type AdminRideRow, type AdminRides, readRides } from '@nawaina/api-client';
import { amount, Button, syrianDay, syrianTime, useOnline } from '@nawaina/web';
import { type MouseEvent, type ReactNode, useCallback, useId, useState } from 'react';
import { goTo, useAddress } from './address.ts';
import type { PageProps } from './pages.ts';
import { LoadingTable, NotOpened, NotRefreshed, OfflineBar, TableOf } from './parts.tsx';
import { ask, type Failure, hasFailed } from './request.tsx';
import { AGAIN_AFTER, isFree, placeName, RideState } from './rides.tsx';
import { Text, type TextId, textOf } from './texts.ts';
import { useBusy } from './use-intention.ts';
import { useLastAnswer } from './use-last-answer.ts';

const STATES = ['all', 'running', 'completed', 'cancelled', 'no_car'] as const;
const PERIODS = ['today', 'yesterday', 'week', 'month'] as const;
/** What the address says, or the first one. */
const chosenOf = <Value extends string>(all: readonly Value[], value: string | null): Value =>
  all.find((one) => one === value) ?? (all[0] as Value);

/** Every ride with where it stands now. It changes by itself, without a reload (AC-20). */
export function RidesPage({ onEnded }: PageProps) {
  const address = useAddress();
  const online = useOnline();
  const state = chosenOf(STATES, address.searchParams.get('state'));
  const period = chosenOf(PERIODS, address.searchParams.get('period'));
  const send = useCallback(
    (signal: AbortSignal, byItself: boolean) =>
      readRides({ query: { state, period, ...(byItself && { byItself: 'true' }) }, signal }),
    [state, period],
  );
  const { data, at, isLoading, isOfAnother, failure, again } = useLastAnswer<AdminRides>(
    send,
    onEnded,
    AGAIN_AFTER,
  );
  const name = useId();

  const choose = (what: 'state' | 'period', value: string) => {
    const next = new URL(address);
    next.searchParams.set(what, value);
    goTo(next.pathname + next.search, { instead: true });
  };

  return (
    <>
      <OfflineBar at={at} />
      <div className="filters">
        <div className="chips" role="radiogroup" aria-label={textOf('rideState')}>
          {STATES.map((one) => (
            <label key={one} className="chip">
              <input
                type="radio"
                name={name}
                checked={one === state}
                disabled={!online}
                onChange={() => choose('state', one)}
              />
              <span>
                <Text id={`rides_${one}`} values={{ count: data?.running ?? '' }} />
              </span>
            </label>
          ))}
        </div>
        <select
          aria-label={textOf('duration')}
          value={period}
          disabled={!online}
          onChange={(event) => choose('period', event.target.value)}
        >
          {PERIODS.map((one) => (
            <option key={one} value={one}>
              {textOf(one)}
            </option>
          ))}
        </select>
      </div>
      {/* The rides of another choice are only shown until those of this one come. */}
      {data && !(isOfAnother && failure) ? (
        <>
          <NotRefreshed failure={failure} onRetry={again} />
          {/* Begins anew with every choice, and with it the older ones. */}
          <Rides
            key={`${state} ${period}`}
            newest={data}
            query={{ state, period }}
            isLoading={isLoading || isOfAnother}
            isOfAnother={isOfAnother}
            onEnded={onEnded}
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

type RidesProps = PageProps & {
  newest: AdminRides;
  query: { state: (typeof STATES)[number]; period: (typeof PERIODS)[number] };
  isLoading: boolean;
  /** Then nothing older may join them. */
  isOfAnother: boolean;
};

function Rides({ newest, query, isLoading, isOfAnother, onEnded }: RidesProps) {
  const [older, setOlder] = useState<{ rides: AdminRideRow[]; next: string | null }>();
  const [before, setBefore] = useState(newest);
  const [failure, setFailure] = useState<Failure>();
  const { isBusy, begin, end } = useBusy();
  const online = useOnline();

  // The newest hundred are asked for again and again. What new rides push out of them joins the older ones.
  if (before !== newest) {
    setBefore(newest);
    const last = Number(newest.rides.at(-1)?.order ?? 0);
    const pushed = before.rides.filter(({ order }) => Number(order) < last);
    // After a long time away there may be a gap between the two, so the older ones are read again.
    if (older && newest.next && pushed.length === before.rides.length) setOlder(undefined);
    else if (older && newest.next) setOlder({ ...older, rides: [...pushed, ...older.rides] });
  }
  const seen = new Set(newest.rides.map(({ id }) => id));
  const rides = [...newest.rides, ...(older?.rides.filter(({ id }) => !seen.has(id)) ?? [])];
  const next = older ? older.next : newest.next;

  const readOn = async () => {
    if (!next || !begin()) return;
    setFailure(undefined);
    const answer = await ask<AdminRides>((signal) =>
      readRides({ query: { ...query, before: next }, signal }),
    );
    end();
    if (!hasFailed(answer)) {
      setOlder((now) => ({ rides: [...(now?.rides ?? []), ...answer.rides], next: answer.next }));
    } else if (answer.problem?.code === 'signed_out') onEnded();
    else setFailure(answer);
  };

  return (
    <>
      <TableOf
        look="rides-table"
        label={textOf('ridesPage')}
        columns={(['ride', 'customer', 'captain', 'destination', 'price', 'state'] as const).map((id) =>
          textOf(id),
        )}
        rows={rides.map((ride) => ({
          id: ride.id,
          cells: [
            <When key="ride" ride={ride} />,
            ride.customer,
            <Labelled key="captain" label="captain">
              {ride.captain ?? (
                <span className="quiet">
                  <Text id="nobody" />
                </span>
              )}
            </Labelled>,
            <Labelled key="destination" label="destination">
              {placeName(ride.to)}
            </Labelled>,
            isFree(ride) ? (
              <span key="price" className="quiet">
                <Text id="free" />
              </span>
            ) : (
              <bdi key="price">{amount(ride.price)}</bdi>
            ),
            <span key="state" className="state-cell">
              <RideState ride={ride} />
              {ride.isMarked && (
                <small>
                  <Text id="needsLook" />
                </small>
              )}
            </span>,
          ],
        }))}
        icon="rides"
        nothing={<Text id="noRides" />}
        isLoading={isLoading}
      />
      {failure && <NotOpened failure={failure} onRetry={readOn} />}
      {next && !failure && (
        <Button kind="secondary" busy={isBusy || isOfAnother} offline={!online} onPress={readOn}>
          <Text id="older" />
        </Button>
      )}
    </>
  );
}

/** On a phone a row is a small card without the titles of its columns. */
const Labelled = ({ label, children }: { label: TextId; children: ReactNode }) => (
  <span>
    <span className="only-in-cards" aria-hidden="true">
      <Text id={label} />:{' '}
    </span>
    {children}
  </span>
);

/** A link, so that it opens in another tab too. Its area is the whole row. */
function When({ ride: { id, number, createdAt } }: { ride: AdminRideRow }) {
  const moment = new Date(createdAt);
  const day = syrianDay(moment);
  const address = `/rides/${id}`;
  const open = (event: MouseEvent) => {
    if (event.ctrlKey || event.metaKey || event.shiftKey || event.button !== 0) return;
    event.preventDefault();
    goTo(address);
  };
  return (
    <a className="row-link" href={address} onClick={open}>
      <time dateTime={createdAt} dir="ltr">
        {day === syrianDay(new Date()) ? syrianTime(moment) : `${day.slice(0, 5)} ${syrianTime(moment)}`}
      </time>
      <small dir="ltr">{number}</small>
    </a>
  );
}
