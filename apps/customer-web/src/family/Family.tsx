// What the family opens from the message, in any browser (F009). Nothing is known of whoever looks, and nothing is
// kept about them. The server decides what is shown; an answer without a car takes the car away here too.
import { getHome, getSharedRide, readLandmarks, type SharedRide } from '@nawaina/api-client';
import {
  type Answer,
  ask,
  Button,
  hasFailed,
  Icon,
  isOurMistake,
  Loading,
  Logo,
  minutesAfter,
  Nothing,
  Notice,
  type PageChange,
  Pages,
  PassengerMark,
  Text as SharedText,
  syrianTime,
  textsFrom,
  timeAgo,
  useOnline,
  Waiting,
} from '@nawaina/web';
import type { NamedPoint, Point } from '@nawaina/web/map';
import { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import texts from './texts.ar.json';

const { Text, textOf } = textsFrom<keyof typeof texts>(texts);
/** After the page itself: the map is three times as large as all the rest. */
const CityMap = lazy(() => import('@nawaina/web/map').then(({ CityMap }) => ({ default: CityMap })));

const ASK_EVERY_MS = 5_000;
/** What has ended changes no more. It only goes away. */
const ASK_AFTER_THE_END_MS = 60_000;
const STALE_AFTER_MS = 60_000;

type Seen = {
  ride?: SharedRide;
  /** When it arrived, by the clock of this device that nobody can turn. */
  at: number;
  isOver: boolean;
  /** The last request came back with nothing. */
  failed?: 'line' | 'ours' | undefined;
};
/** What everybody may ask for the link: from its state to the end of the page. */
type Page = 'loading' | 'failed' | 'live' | 'searching' | 'arrived' | 'broke' | 'cancelled' | 'over';

/** Follows the ride until it is over. The way is only sent when it changed. */
function useRide(token: string) {
  const [seen, setSeen] = useState<Seen>({ at: 0, isOver: false });
  const way = useRef<{ id: string; line: Point[] } | undefined>(undefined);
  const latest = useRef(seen);
  latest.current = seen;
  const isOnItsWay = useRef(false);
  const load = useCallback(async () => {
    if (isOnItsWay.current || latest.current.isOver) return;
    isOnItsWay.current = true;
    const answer: Answer<SharedRide> = await ask((signal) =>
      getSharedRide({ path: { token }, query: way.current ? { has: way.current.id } : {}, signal }),
    );
    isOnItsWay.current = false;
    if (hasFailed(answer)) {
      if (answer.problem?.code === 'share_over') setSeen({ at: 0, isOver: true });
      else setSeen((before) => ({ ...before, failed: isOurMistake(answer) ? 'ours' : 'line' }));
      return;
    }
    const { captain } = answer;
    if (!captain?.wayId) way.current = undefined;
    else if (captain.line) way.current = { id: captain.wayId, line: captain.line };
    const line = way.current?.line ?? null;
    setSeen({
      ride: { ...answer, captain: captain && { ...captain, line } },
      at: performance.now(),
      isOver: false,
    });
  }, [token]);

  const hasEnded = Boolean(seen.ride?.endedAt);
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout>;
    let isGone = false;
    const again = async () => {
      if (document.visibilityState === 'visible') await load();
      if (!isGone) timer = setTimeout(again, hasEnded ? ASK_AFTER_THE_END_MS : ASK_EVERY_MS);
    };
    if (latest.current.ride) timer = setTimeout(again, hasEnded ? ASK_AFTER_THE_END_MS : ASK_EVERY_MS);
    else void again();
    // Whoever comes back to the page or to the network sees the present at once.
    const now = () => {
      if (document.visibilityState === 'visible') void load();
    };
    document.addEventListener('visibilitychange', now);
    addEventListener('online', now);
    return () => {
      isGone = true;
      clearTimeout(timer);
      document.removeEventListener('visibilitychange', now);
      removeEventListener('online', now);
    };
  }, [load, hasEnded]);
  return { ...seen, load };
}

const pageOf = ({ ride, isOver, failed }: Seen): Page => {
  if (isOver) return 'over';
  if (!ride) return failed ? 'failed' : 'loading';
  switch (ride.state) {
    case 'searching':
    case 'arrived':
    case 'broke':
    case 'cancelled':
      return ride.state;
    default:
      return 'live';
  }
};
const change = (from: string, to: string): PageChange =>
  from === 'live' && to === 'arrived' ? 'starts' : 'forward';

export function Family({ token }: { token: string }) {
  const seen = useRide(token);
  const page = pageOf(seen);
  const { ride } = seen;
  const [phone, setPhone] = useState<string | null>(null);
  const online = useOnline();
  useEffect(() => {
    if (!ride || phone) return;
    let isGone = false;
    void ask((signal) => getHome({ signal })).then((home) => {
      if (!isGone && !hasFailed(home)) setPhone(home.supportPhone);
    });
    return () => {
      isGone = true;
    };
    // Again with every new page of the ride, for whoever had no line the first time.
  }, [page, phone]);

  const person = ride && { name: ride.firstName, isWoman: ride.gender === 'woman' };
  const call = phone && (
    <Button kind="call" onPress={() => location.assign(`tel:${phone}`)}>
      <Text id="callUs" />
    </Button>
  );
  return (
    <div className="family" data-page={page}>
      <header>
        <Logo />
        <span>
          {person && (page === 'live' || page === 'searching') ? (
            <Said id="shares" of={person} />
          ) : (
            <Text id="someRide" />
          )}
        </span>
      </header>
      <Pages name={page} change={change}>
        {ride && person && page === 'live' && (
          <OnTheWay
            ride={ride}
            at={seen.at}
            person={person}
            isOffline={!online}
            failed={Boolean(seen.failed)}
            call={call}
          />
        )}
        {ride && person && page === 'arrived' && (
          <main className="family-arrived on-brand">
            <div className="family-middle">
              <PassengerMark />
              <h1>
                <Said id="arrived" of={person} values={{ time: timeAt(ride.endedAt) }} />
              </h1>
              {ride.toName && (
                <p>
                  <Text id="toPlace" values={{ place: ride.toName }} />
                </p>
              )}
            </div>
            <p>
              <Text id="linkEnds" values={{ time: timeAt(ride.linkEndsAt) }} />
            </p>
          </main>
        )}
        {ride && person && page === 'broke' && (
          <Plain
            icon="attention"
            title={<Said id="broke" of={person} />}
            text={<Said id="brokeWhat" of={person} values={{ time: timeAt(ride.endedAt) }} />}
          >
            {call}
          </Plain>
        )}
        {person && page === 'cancelled' && (
          <Plain icon="information" title={<Text id="off" />} text={<Said id="offWhat" of={person} />} />
        )}
        {page === 'over' && <Plain icon="time" title={<Text id="over" />} text={<Text id="overWhat" />} />}
        {person && page === 'searching' && (
          <main>
            <div className="family-middle">
              <Waiting>
                <Said id="search" of={person} />
              </Waiting>
              <p>
                <Said id="searchWhat" of={person} />
              </p>
            </div>
            {call}
          </main>
        )}
        {page === 'loading' && (
          <main>
            <div className="family-middle">
              <Loading>
                <Text id="opens" />
              </Loading>
            </div>
          </main>
        )}
        {page === 'failed' && (
          <Plain
            icon="offline"
            title={<Text id="notOpened" />}
            text={<Text id={seen.failed === 'ours' ? 'notOpenedOurs' : 'notOpenedWhat'} />}
          >
            <Again load={seen.load} />
          </Plain>
        )}
      </Pages>
    </div>
  );
}

const timeAt = (moment: string | null) => (moment ? syrianTime(new Date(moment)) : '');

type Person = { name: string; isWoman: boolean };
type Gendered = {
  [Id in keyof typeof texts]: Id extends `${infer Word}Woman` ? Word : never;
}[keyof typeof texts];
/** Arabic says it in another way of a woman. The server knows which. */
const Said = ({ id, of, values }: { id: Gendered; of: Person; values?: Record<string, string> }) => (
  <Text
    id={`${id}${of.isWoman ? 'Woman' : 'Man'}` as keyof typeof texts}
    values={{ name: of.name, ...values }}
  />
);

function Again({ load }: { load: () => Promise<void> }) {
  const [isBusy, setBusy] = useState(false);
  return (
    <Button
      busy={isBusy}
      onPress={() => {
        setBusy(true);
        void load().finally(() => setBusy(false));
      }}
    >
      <SharedText id="retry" />
    </Button>
  );
}

type PlainProps = {
  icon: Parameters<typeof Icon>[0]['name'];
  title: React.ReactNode;
  text: React.ReactNode;
  children?: React.ReactNode;
};
const Plain = ({ icon, title, text, children }: PlainProps) => (
  <main>
    <div className="family-middle">
      <Nothing picture={<Icon name={icon} />} title={title} text={text} />
    </div>
    {children}
  </main>
);

type OnTheWayProps = {
  ride: SharedRide;
  at: number;
  person: Person;
  /** The browser says that it has no line, or the last request came back with nothing. */
  isOffline: boolean;
  failed: boolean;
  call: React.ReactNode;
};
function OnTheWay({ ride, at, person, isOffline, failed, call }: OnTheWayProps) {
  const { captain, state } = ride;
  // How long ago something was, by the clock of the server and what has passed here since.
  const [now, setNow] = useState(() => performance.now());
  useEffect(() => {
    const timer = setInterval(() => setNow(performance.now()), 1_000);
    return () => clearInterval(timer);
  }, []);
  const sinceAnswer = Math.max(0, now - at);
  const presently = Date.parse(ride.now) + sinceAnswer;
  const positionAt = captain?.positionAt ? Date.parse(captain.positionAt) : undefined;
  const ago = positionAt === undefined ? undefined : Math.max(0, presently - positionAt);
  const isStale = ago !== undefined && ago > STALE_AFTER_MS;
  const minutes = captain?.minutes ?? null;
  const expected =
    minutes === null
      ? undefined
      : syrianTime(new Date((isStale && positionAt ? positionAt : Date.parse(ride.now)) + minutes * 60_000));
  const target = state === 'riding' ? ride.to : ride.from;

  return (
    <main className="family-live">
      <RideMap ride={ride} isStale={isStale} target={target} />
      <div className="family-words">
        <div>
          <h1>
            <Said id={state === 'coming' ? 'waits' : state === 'riding' ? 'rides' : 'isThere'} of={person} />
          </h1>
          <p>
            {state === 'at_pickup' ? (
              <Said id="startsSoon" of={person} />
            ) : isStale && expected ? (
              state === 'riding' && <Text id="wasExpected" values={{ time: expected }} />
            ) : minutes !== null && expected ? (
              <Said
                id={state === 'riding' ? 'arrivesIn' : ride.from?.name ? 'comesIn' : 'comesInNowhere'}
                of={person}
                values={{
                  minutes: minutesAfter(Math.max(1, minutes)),
                  time: expected,
                  from: ride.from?.name ?? '',
                }}
              />
            ) : (
              state === 'coming' && <Said id="comes" of={person} />
            )}
          </p>
        </div>
        {isOffline || (failed && sinceAnswer > 2 * ASK_EVERY_MS) ? (
          <Notice kind="offline">
            <Text id="offline" values={{ ago: timeAgo(ago ?? sinceAnswer) }} />
          </Notice>
        ) : isStale ? (
          <Notice kind="warning">
            <Text id="stale" values={{ ago: timeAgo(ago) }} />
          </Notice>
        ) : (
          <p className="family-fresh" data-has-place={ago !== undefined}>
            <i />
            <span>
              {ago === undefined ? (
                <Text id="noPlaceYet" />
              ) : (
                <Text id="fresh" values={{ ago: timeAgo(ago) }} />
              )}
            </span>
          </p>
        )}
        {captain && (
          <div className="family-car">
            <span className="family-face" aria-hidden="true">
              {captain.firstName[0]}
            </span>
            <div>
              <b>{captain.firstName}</b>
              <span>
                <Text id="car" values={{ model: captain.model, colour: captain.colour }} />
              </span>
            </div>
            <b className="family-plate" dir="ltr">
              {captain.plate}
            </b>
            <p>
              <span>
                <Text id="to" />
              </span>
              <b>{ride.toName ?? <Text id="chosenPlace" />}</b>
            </p>
          </div>
        )}
        {call && (
          <>
            <p>
              <Said id="worried" of={person} />
            </p>
            {call}
          </>
        )}
      </div>
    </main>
  );
}

const distance = (a: Point, b: Point) =>
  Math.hypot(a.latitude - b.latitude, (a.longitude - b.longitude) * Math.cos((a.latitude * Math.PI) / 180));

function RideMap({ ride, isStale, target }: { ride: SharedRide; isStale: boolean; target: Point | null }) {
  const car = ride.captain?.position ?? undefined;
  const [names, setNames] = useState<NamedPoint[]>();
  useEffect(() => {
    let isGone = false;
    void ask((signal) => readLandmarks({ signal })).then((all) => {
      if (!isGone && !hasFailed(all)) setNames(all.landmarks);
    });
    return () => {
      isGone = true;
    };
  }, []);
  // The view follows in steps. With every place of the car it would pull the map from under a finger.
  const view = useRef<{ state: string; from?: Point | undefined; points: Point[] }>({
    state: '',
    points: [],
  });
  const isOld = () => {
    const { state, from } = view.current;
    if (state !== ride.state || Boolean(from) !== Boolean(car)) return true;
    return Boolean(
      car && from && target && distance(car, from) > Math.max(distance(from, target) / 4, 0.002),
    );
  };
  if (isOld()) {
    const points = [car, target].filter((point): point is Point => Boolean(point));
    view.current = { state: ride.state, from: car, points };
  }
  const line = ride.captain?.line ?? undefined;
  const chosen = useMemo(() => target ?? undefined, [target?.latitude, target?.longitude]);
  if (view.current.points.length === 0) return null;
  return (
    <div className="family-map">
      <Suspense fallback={<div className="city-map-coming" />}>
        <CityMap
          view={view.current.points}
          names={names}
          route={line ?? undefined}
          chosen={chosen}
          car={car}
          isCarStale={isStale}
        />
      </Suspense>
    </div>
  );
}
