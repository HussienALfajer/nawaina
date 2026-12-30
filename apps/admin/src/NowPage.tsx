import { type LiveMap, readLandmarks, readLiveMap } from '@nawaina/api-client';
import { Icon, Nothing, syrianTime, timeAgo, useOnline } from '@nawaina/web';
import { CityMap, type Mark, type NamedPoint, type Point } from '@nawaina/web/map';
import { type ReactNode, useCallback, useEffect, useRef, useState } from 'react';
import { STALE_AFTER, useServerClock } from './AlarmPage.tsx';
import { goTo } from './address.ts';
import type { PersonalPageProps } from './pages.ts';
import { Avatar, Chips, LoadingCards, NotOpened, NotRefreshed, OfflineBar, Pill } from './parts.tsx';
import { ask, hasFailed } from './request.tsx';
import { placeName } from './rides.tsx';
import { Text, textOf } from './texts.ts';
import { useLastAnswer } from './use-last-answer.ts';

const AGAIN_AFTER = 5_000;
type Which = 'all' | 'free' | 'riding';
type Car = {
  id: string;
  name: string;
  plate: string;
  car: string;
  colour: string;
  place: Point | null;
  placeAt: string | null;
  ride?: LiveMap['rides'][number];
  captainId?: string;
};

/** «الآن»: everybody at work, their rides and the alarms, on one map (AC-12). */
export function NowPage({ person, onEnded }: PersonalPageProps) {
  const send = useCallback(
    (signal: AbortSignal, byItself: boolean) =>
      readLiveMap({ query: byItself ? { byItself: 'true' } : {}, signal }),
    [],
  );
  const { data, at, failure, again } = useLastAnswer<LiveMap>(send, onEnded, AGAIN_AFTER);
  const online = useOnline();
  return (
    <>
      <OfflineBar at={at} />
      {data ? (
        <>
          <NotRefreshed failure={failure} onRetry={again} />
          <Live live={data} seesCaptains={person.permissions.includes('readCaptains')} />
        </>
      ) : failure ? (
        <NotOpened failure={failure} onRetry={again} />
      ) : (
        online && <LoadingCards />
      )}
    </>
  );
}

/** Azaz, while nobody is on the map. */
const MIDDLE: Point = { longitude: 37.0443, latitude: 36.5862 };

function Live({ live, seesCaptains }: { live: LiveMap; seesCaptains: boolean }) {
  const now = useServerClock(live.now);
  const [which, setWhich] = useState<Which>('all');
  const [chosen, setChosen] = useState<string>();
  const [names, setNames] = useState<NamedPoint[]>();
  useEffect(() => {
    ask((signal) => readLandmarks({ signal })).then((answer) => {
      if (!hasFailed(answer)) setNames(answer.landmarks);
    });
  }, []);
  const riding = live.rides.map(({ captain, id, ...ride }): Car => {
    return { ...ride, id: `ride ${id}`, name: captain, ride: { ...ride, captain, id } };
  });
  const free = live.captains.map((one): Car => ({ ...one, id: `free ${one.id}`, captainId: one.id }));
  const all = [...riding, ...free];
  const shown = which === 'all' ? all : which === 'free' ? free : riding;
  const one = shown.find(({ id }) => id === chosen);
  const isStale = ({ placeAt }: { placeAt: string | null }) =>
    placeAt !== null && now - Date.parse(placeAt) > STALE_AFTER;

  const marks: Mark[] = [
    ...shown.flatMap((car): Mark[] =>
      car.place
        ? [
            {
              ...{ id: car.id, at: car.place, kind: 'car', icon: 'taxi', isFree: !car.ride },
              ...{ isStale: isStale(car), isChosen: car.id === chosen },
              name: textOf(car.ride ? 'carInRide' : 'carFree', { name: car.name }),
              label: car.id === chosen ? car.name : undefined,
              onPress: () => setChosen(car.id === chosen ? undefined : car.id),
            },
          ]
        : [],
    ),
    ...live.alarms.flatMap((alarm): Mark[] =>
      alarm.place
        ? [
            {
              ...{ id: alarm.id, at: alarm.place, kind: 'alarm', icon: 'emergency' },
              name: textOf('alarmFrom', { name: alarm.name }),
              label: alarm.name,
              isStale: isStale(alarm),
              onPress: () => goTo(`/alarms/${alarm.id}`),
            },
          ]
        : [],
    ),
  ];
  // The view is chosen when somebody asks for another one, and stays while the cars drive.
  const view = useRef<{ of: string; points: Point[] }>({ of: '', points: [MIDDLE] });
  const points = one?.place ? [one.place] : marks.map((mark) => mark.at);
  const of = `${which} ${chosen ?? ''} ${points.length > 0}`;
  if (view.current.of !== of) view.current = { of, points: points.length > 0 ? points : [MIDDLE] };

  return (
    <>
      <Chips<Which>
        label={textOf('whoOnTheMap')}
        chosen={which}
        onChoose={(value) => {
          setWhich(value);
          setChosen(undefined);
        }}
        choices={[
          { value: 'all', words: <Text id="allOfThem" values={{ count: all.length }} /> },
          { value: 'free', words: <Text id="freeOnes" values={{ count: free.length }} /> },
          { value: 'riding', words: <Text id="ridingOnes" values={{ count: riding.length }} /> },
        ]}
      />
      <div className="ride-parts now-parts">
        <div className="ride-map">
          <CityMap view={view.current.points} names={names} chosen={one?.ride?.to} marks={marks} />
        </div>
        {one ? (
          <Chosen
            car={one}
            now={now}
            {...{ isStale: isStale(one), seesCaptains }}
            onAll={() => setChosen(undefined)}
          />
        ) : shown.length === 0 ? (
          <div className="card">
            <Nothing
              picture={<Icon name="captain" />}
              title={<Text id={which === 'riding' ? 'nobodyRides' : 'nobodyWorks'} />}
              text={<Text id="appearsHere" />}
            />
          </div>
        ) : (
          <ul className="card now-list">
            {shown.map((car) => (
              <li key={car.id}>
                <button type="button" onClick={() => setChosen(car.id)}>
                  <Avatar name={car.name} />
                  <span>
                    <b>{car.name}</b>
                    <small>
                      {car.place === null ? (
                        <Text id="noPlaceYet" />
                      ) : isStale(car) && car.placeAt ? (
                        <Text id="lastPlaceAt" values={{ time: syrianTime(new Date(car.placeAt)) }} />
                      ) : car.ride ? (
                        <Text id="toPlace" values={{ place: placeName(car.ride.to) }} />
                      ) : (
                        `${car.car}، ${car.colour}`
                      )}
                    </small>
                  </span>
                  <Pill kind={car.ride ? 'info' : 'good'}>
                    <Text id={car.ride ? `now_${stateOf(car.ride)}` : 'now_free'} />
                  </Pill>
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>
    </>
  );
}

const stateOf = ({ state }: LiveMap['rides'][number]) =>
  state === 'in_progress' ? 'riding' : state === 'arrived' ? 'at_pickup' : 'coming';

const Pair = ({ label, value }: { label: ReactNode; value: ReactNode }) => (
  <p className="pair">
    <span>{label}</span> <b>{value}</b>
  </p>
);
type ChosenProps = { car: Car; now: number; isStale: boolean; seesCaptains: boolean; onAll: () => void };
function Chosen({ car, now, isStale, seesCaptains, onAll }: ChosenProps) {
  const to = car.ride ? `/rides/${car.ride.id}` : `/captains/${car.captainId}`;
  return (
    <div className="card roomy now-one">
      <div className="now-one-head">
        <Avatar name={car.name} />
        <b>{car.name}</b>
      </div>
      <Pair
        label={<Text id="theCar" />}
        value={
          <>
            {car.car}، {car.colour}، <span className="plate">{car.plate}</span>
          </>
        }
      />
      <Pair
        label={<Text id="howItStands" />}
        value={<Text id={car.ride ? `now_${stateOf(car.ride)}` : 'now_free'} />}
      />
      {car.ride && (
        <>
          <Pair label={<Text id="passenger" />} value={car.ride.customer} />
          <Pair label={<Text id="destination" />} value={placeName(car.ride.to)} />
        </>
      )}
      <Pair
        label={<Text id="lastPlaceHeard" />}
        value={
          car.placeAt === null ? (
            <Text id="noPlaceYet" />
          ) : isStale ? (
            <Text id="atTime" values={{ time: syrianTime(new Date(car.placeAt)) }} />
          ) : (
            <Text id="ago" values={{ ago: timeAgo(now - Date.parse(car.placeAt)) }} />
          )
        }
      />
      <div className="actions">
        {(car.ride || seesCaptains) && (
          <a
            className="small-button"
            href={to}
            onClick={(event) => {
              if (event.ctrlKey || event.metaKey || event.shiftKey) return;
              event.preventDefault();
              goTo(to);
            }}
          >
            <Text id={car.ride ? 'openHisRide' : 'openCaptain'} />
          </a>
        )}
        <button type="button" className="small-button plain" onClick={onAll}>
          <Text id="showAll" />
        </button>
      </div>
    </div>
  );
}
