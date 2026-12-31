import {
  type AlarmPage as Alarm,
  type AlarmChat,
  closeAlarm,
  followAlarm,
  type Problem,
  readAlarm,
  readAlarmChat,
  readLandmarks,
  showAlarmNumber,
} from '@nawaina/api-client';
import {
  Button,
  Icon,
  Nothing,
  Notice,
  Sheet,
  syrianDay,
  syrianTime,
  timeAgo,
  useOnline,
} from '@nawaina/web';
import { CityMap, type Mark, type NamedPoint, type Point } from '@nawaina/web/map';
import { type ReactNode, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { goTo } from './address.ts';
import { useAlarms } from './alarms.tsx';
import type { OnePageProps } from './pages.ts';
import {
  Avatar,
  LoadingCards,
  NotOpened,
  NotRefreshed,
  OfflineBar,
  PhoneNumber,
  Pill,
  useToast,
} from './parts.tsx';
import { Question } from './Question.tsx';
import { ask, failureText, hasFailed } from './request.tsx';
import { placeName } from './rides.tsx';
import { Text, textOf } from './texts.ts';
import { useLastAnswer } from './use-last-answer.ts';
import { useSend } from './use-send.ts';

const AGAIN_AFTER = 3_000;
/** Older than this, a place is where somebody was. */
export const STALE_AFTER = 60_000;

/** One alarm: who, where, and what is done about it (AC-5 to AC-8, AC-13). */
export function AlarmPage({ id, onTitle, onEnded }: OnePageProps) {
  const send = useCallback(
    (signal: AbortSignal, byItself: boolean) =>
      readAlarm({ path: { id }, query: byItself ? { byItself: 'true' } : {}, signal }),
    [id],
  );
  const { data, at, failure, again } = useLastAnswer<Alarm>(send, onEnded, AGAIN_AFTER);
  const online = useOnline();
  useEffect(() => onTitle(textOf('alarmsPage')), [onTitle]);
  // The news is faster than the next look at the page.
  const { open } = useAlarms();
  const mine = open.find((one) => one.id === id);
  const news = JSON.stringify([mine?.state, mine?.follower?.name, mine?.rings]);
  // biome-ignore lint/correctness/useExhaustiveDependencies: other news is why it is read again
  useEffect(() => void again(), [news, again]);
  return (
    <>
      <OfflineBar at={at} />
      {data ? (
        <One alarm={data} again={again} onEnded={onEnded}>
          <NotRefreshed failure={failure} onRetry={again} />
        </One>
      ) : failure?.problem?.code === 'not_found' ? (
        <div className="card">
          <Nothing picture={<Icon name="emergency" />} title={<Text id="noSuchAlarm" />} text="">
            <Button kind="secondary" onPress={() => goTo('/alarms')}>
              <Text id="toAlarms" />
            </Button>
          </Nothing>
        </div>
      ) : failure ? (
        <NotOpened failure={failure} onRetry={again} />
      ) : (
        online && <LoadingCards />
      )}
    </>
  );
}

/** The clock of the server, going on between two of its answers. */
export function useServerClock(now: string): number {
  const heard = useRef({ now, at: performance.now() });
  if (heard.current.now !== now) heard.current = { now, at: performance.now() };
  const [, tick] = useState(0);
  useEffect(() => {
    const timer = setInterval(() => tick((count) => count + 1), 1_000);
    return () => clearInterval(timer);
  }, []);
  return Date.parse(heard.current.now) + performance.now() - heard.current.at;
}

const minutesAndSeconds = (ms: number) => {
  const seconds = Math.max(0, Math.floor(ms / 1_000));
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;
};
const firstOf = (name: string) => name.split(' ')[0] ?? name;
const answered = ({ code }: Partial<Problem>) => code === 'already_followed' || code === 'alarm_closed';

type OneProps = { alarm: Alarm; again: () => Promise<void>; onEnded: () => void; children: ReactNode };
/** What failed stands below the head: above it, it would push «أنا أتابعها» away from under the finger. */
function One({ alarm, again, onEnded, children }: OneProps) {
  const { side, state, follower, ride, customer, captain } = alarm;
  const now = useServerClock(alarm.now);
  const news = useAlarms();
  const { say, toast } = useToast();
  const [isAsked, setAsked] = useState(false);
  const online = useOnline();
  const changed = async () => {
    news.again();
    await again();
  };
  const following = useSend(onEnded, (problem) => {
    if (!answered(problem)) return false;
    say(<Text id={problem.code === 'alarm_closed' ? 'closedMeanwhile' : 'followedMeanwhile'} />, false);
    void changed();
    return true;
  });
  const closing = useSend(onEnded, (problem) => {
    if (!answered(problem)) return false;
    setAsked(false);
    say(<Text id={problem.code === 'alarm_closed' ? 'closedMeanwhile' : 'somebodyElseFollows'} />, false);
    void changed();
    return true;
  });
  const name = firstOf((side === 'customer' ? customer : captain)?.name ?? '');
  const isWoman = side === 'customer' && customer?.gender === 'woman';
  const follow = async () => {
    const { id } = alarm;
    // After somebody lost it, it may be followed again by the same person.
    const about = { follow: id, lost: alarm.lostFollower, at: alarm.everybodyWhy };
    const send = await following.send(about, (options) => followAlarm({ path: { id }, ...options }), changed);
    if (send) say(<Text id="youFollowNow" />);
  };
  const close = async (reason: string) => {
    const { id } = alarm;
    const closed = await closing.send(
      { close: id, reason },
      (options) => closeAlarm({ path: { id }, body: { reason }, ...options }),
      changed,
    );
    if (!closed) return;
    setAsked(false);
    say(<Text id="alarmClosed" />);
  };
  const isMine = state === 'followed' && follower?.isMe === true;

  return (
    <>
      <div className="alarm-head" data-state={state}>
        <span className="alarm-sign">
          <Icon name="emergency" />
        </span>
        <div>
          <h2>
            <Text
              id={side === 'captain' ? 'captainAsksForHelp' : isWoman ? 'sheAsksForHelp' : 'heAsksForHelp'}
              values={{ name }}
            />
          </h2>
          <p>
            {ride ? (
              <a
                href={`/rides/${ride.id}`}
                onClick={(event) => {
                  event.preventDefault();
                  goTo(`/rides/${ride.id}`);
                }}
              >
                <Text id="inRide" values={{ ride: ride.number }} />
              </a>
            ) : (
              <Text id="outsideRide" />
            )}
            {'، '}
            {alarm.closedAt ? (
              <Text
                id="onDayAt"
                values={{
                  day: syrianDay(new Date(alarm.pressedAt)),
                  time: syrianTime(new Date(alarm.pressedAt)),
                }}
              />
            ) : (
              <>
                <Text id="sinceClock" />{' '}
                <bdi className="alarm-clock">{minutesAndSeconds(now - Date.parse(alarm.pressedAt))}</bdi>
              </>
            )}
          </p>
        </div>
        {state === 'ringing' ? (
          <Button busy={following.isBusy} offline={!online} onPress={follow}>
            <Text id="iFollowIt" />
          </Button>
        ) : (
          <Pill kind={state === 'closed' ? 'quiet' : 'good'}>
            {state === 'closed' ? (
              <Text id="alarmIsClosed" />
            ) : isMine ? (
              <Text id="youFollowIt" />
            ) : (
              <Text id="followedBy" values={{ name: follower?.name ?? '' }} />
            )}
          </Pill>
        )}
      </div>
      {children}
      {following.failure && <Notice kind="error">{failureText(following.failure)}</Notice>}
      {state === 'closed' && (
        <Notice kind="information">
          <Text
            id="closedWith"
            values={{
              reason: alarm.reason ?? '',
              time: alarm.closedAt ? syrianTime(new Date(alarm.closedAt)) : '',
              name: follower?.name ?? '',
            }}
          />
        </Notice>
      )}
      {state !== 'closed' && alarm.noPlace && !alarm.place && (
        <Notice kind="warning">
          <Text id={alarm.noPlace === 'refused' ? 'placeRefused' : 'placeUnknown'} />
        </Notice>
      )}
      {state !== 'closed' && alarm.fineAt && (
        <Notice kind="information">
          <Text id={side === 'customer' && isWoman ? 'sheWroteFine' : 'heWroteFine'} values={{ name }} />
        </Notice>
      )}
      <div className="ride-parts alarm-parts">
        {(alarm.place || alarm.car?.place) && <Where alarm={alarm} name={name} now={now} />}
        <div className="ride-side">
          <div className="card people">
            {(['customer', 'captain'] as const).map((whose) => (
              <Person key={whose} {...{ alarm, whose, onEnded }} onShown={say} />
            ))}
          </div>
          {alarm.policePhone && state !== 'closed' && (
            <Button kind="danger" icon="call" onPress={() => location.assign(`tel:${alarm.policePhone}`)}>
              <Text id="callPolice" />
            </Button>
          )}
          {ride && state !== 'closed' && (
            <p className="quiet">
              <Text id="otherSideKnowsNothing" />
            </p>
          )}
          {state !== 'closed' && (
            <Button
              kind="secondary"
              offline={!online}
              missing={isMine ? undefined : <Text id={follower ? 'followerCloses' : 'followFirst'} />}
              onPress={() => setAsked(true)}
            >
              <Text id="overClose" />
            </Button>
          )}
        </div>
      </div>
      {state === 'ringing' && alarm.everybodyWhy && <Everybody alarm={alarm} />}
      {ride && <Between key={alarm.id} alarm={alarm} onEnded={onEnded} />}
      <Sheet isOpen={isAsked} title={<Text id="howDidItEnd" />} onClose={() => setAsked(false)}>
        {isAsked && (
          <Question
            text={<Text id="notWithoutWords" />}
            reasons={['byMistake', 'quarrelOver', 'policeCame', 'accident']}
            go="closeIt"
            isBusy={closing.isBusy}
            failure={closing.failure}
            onGo={close}
          />
        )}
      </Sheet>
      {toast}
    </>
  );
}

/** What the two wrote to each other. Only a press opens it, because each time is written into the log (AC-3 of S-024). */
function Between({ alarm, onEnded }: { alarm: Alarm; onEnded: () => void }) {
  const { id, customer, captain } = alarm;
  const { send, isBusy, failure } = useSend(onEnded);
  const online = useOnline();
  const [opened, setOpened] = useState<{ chat: AlarmChat; times: number }>();
  const times = opened?.times ?? 0;
  const open = async () => {
    // Every press is a look of its own.
    const chat = await send({ chat: id, times }, (options) => readAlarmChat({ path: { id }, ...options }));
    if (chat) setOpened({ chat, times: times + 1 });
  };
  const messages = opened?.chat.messages ?? [];
  return (
    <section className="ride-section" aria-labelledby="between-them">
      <h2 id="between-them">
        <Text id="chatBetween" />
      </h2>
      <div className="card roomy between">
        {messages.length > 0 && (
          <div className="talk">
            {messages.map(({ number, by, text, sentAt }) => (
              <p key={number} className="bubble" data-by={by === 'customer' ? 'team' : 'person'}>
                <b>{firstOf((by === 'customer' ? customer : captain)?.name ?? '')}</b>
                <span dir="auto">{text}</span>
                <time>{syrianTime(new Date(sentAt))}</time>
              </p>
            ))}
          </div>
        )}
        {opened && messages.length === 0 && (
          <p>
            <Text id="wroteNothing" />
          </p>
        )}
        {failure && <Notice kind="error">{failureText(failure)}</Notice>}
        <div className="between-foot">
          <button
            type="button"
            className="small-button plain"
            disabled={!online || isBusy}
            aria-busy={isBusy}
            onClick={open}
          >
            <Text id={opened ? 'readChatAgain' : 'openChat'} />
          </button>
          <small className="quiet">
            <Text id="chatIsLogged" />
          </small>
        </div>
      </div>
    </section>
  );
}

/** Why it rings at everybody, and what the panel of each of them does. */
function Everybody({ alarm: { everybodyWhy, lostFollower, people } }: { alarm: Alarm }) {
  const isHeard = people.some(({ panel }) => panel === 'open');
  return (
    <div className="alarm-everybody" role="status">
      <b>
        {everybodyWhy === 'follower_gone' ? (
          <Text id="why_follower_gone" values={{ name: lostFollower ?? '' }} />
        ) : (
          <Text id={everybodyWhy === 'no_answer' ? 'why_no_answer' : 'why_nobody_on_duty'} />
        )}{' '}
        <Text id={isHeard ? 'ringsAtEverybody' : 'nobodyHears'} />
      </b>
      <div className="alarm-people">
        {people.map(({ name, isOnDuty, panel, isMe }) => {
          const isLost = everybodyWhy === 'follower_gone' && name === lostFollower;
          return (
            <span key={name} data-panel={panel}>
              <Avatar name={name} />
              <span>
                <b>{isMe ? <Text id="meNamed" values={{ name }} /> : name}</b>
                <small>
                  <Text id={isLost ? 'wasFollowing' : isOnDuty ? `onDuty_${panel}` : `rings_${panel}`} />
                </small>
              </span>
            </span>
          );
        })}
      </div>
    </div>
  );
}

function Where({ alarm, name, now }: { alarm: Alarm; name: string; now: number }) {
  const { place, car, ride, state } = alarm;
  const [names, setNames] = useState<NamedPoint[]>();
  useEffect(() => {
    ask((signal) => readLandmarks({ signal })).then((answer) => {
      if (!hasFailed(answer)) setNames(answer.landmarks);
    });
  }, []);
  const shown = place ?? car?.place;
  const isStale = (takenAt: string) => state !== 'closed' && now - Date.parse(takenAt) > STALE_AFTER;
  const marks: Mark[] = [];
  if (car?.place && state !== 'closed') {
    marks.push({
      ...{ id: 'car', kind: 'car' as const, icon: 'taxi' as const, at: car.place.at },
      ...{ name: textOf('carOf', { plate: car.plate }), isStale: isStale(car.place.takenAt) },
    });
  }
  if (place) {
    marks.push({
      ...{ id: 'alarm', kind: 'alarm' as const, icon: 'emergency' as const, at: place.at },
      ...{ name: textOf('placeOf', { name }), isStale: isStale(place.takenAt) },
    });
  }
  const { longitude, latitude } = shown?.at ?? { longitude: 0, latitude: 0 };
  // The view follows only when the point would leave it: a map that moves by itself cannot be read.
  const view = useRef<Point[]>([]);
  const middle = view.current[0];
  if (!middle || Math.hypot(middle.latitude - latitude, middle.longitude - longitude) > 0.006)
    view.current = [{ longitude, latitude }];
  const to = useMemo(() => ride?.to, [ride?.to.longitude, ride?.to.latitude]);
  if (!shown) return null;
  const ago = timeAgo(now - Date.parse(shown.takenAt));
  return (
    <div className="ride-map">
      <CityMap view={view.current} names={names} chosen={to} marks={marks} />
      <p className="alarm-where" data-stale={isStale(shown.takenAt)}>
        <Icon name="place" />
        <span>
          {shown.near ? (
            <Text id="near" values={{ near: shown.near }} />
          ) : (
            <Text id={state === 'closed' ? 'nearNothing' : 'lastPlaceAgo'} values={{ ago }} />
          )}
          {shown.near && state !== 'closed' && (
            <>
              {'، '}
              <Text id="ago" values={{ ago }} />
            </>
          )}
          {shown.accuracy !== null && shown.accuracy > 50 && (
            <>
              {'، '}
              <Text id="within" values={{ metres: Math.round(shown.accuracy) }} />
            </>
          )}
        </span>
      </p>
      {ride && (ride.from.name || ride.to.name) && (
        <p className="quiet">
          <Text id="fromPlaceTo" values={{ from: placeName(ride.from), to: placeName(ride.to) }} />
        </p>
      )}
    </div>
  );
}

type PersonProps = {
  alarm: Alarm;
  whose: 'customer' | 'captain';
  onShown: (words: ReactNode) => void;
  onEnded: () => void;
};
function Person({ alarm, whose, onShown, onEnded }: PersonProps) {
  const { send, isBusy, failure } = useSend(onEnded);
  const [number, setNumber] = useState<string>();
  const online = useOnline();
  const person = alarm[whose];
  if (!person) return null;
  const { car, side, id, state } = alarm;
  const show = async (toCall: boolean) => {
    if (number && !toCall) return;
    const answer = await send({ whose, toCall }, (options) =>
      showAlarmNumber({ path: { id }, body: { whose, toCall }, ...options }),
    );
    if (!answer) return;
    setNumber(answer.number);
    if (toCall) location.assign(`tel:${answer.number}`);
    else onShown(<Text id="numberShown" />);
  };
  return (
    <div className="ride-person">
      <Avatar name={person.name} />
      <span>
        <b>{person.name}</b>
        <small>
          <Text
            id={
              whose === 'captain'
                ? side === 'captain'
                  ? 'captainPressed'
                  : 'captain'
                : side === 'customer'
                  ? person.gender === 'woman'
                    ? 'shePressed'
                    : 'hePressed'
                  : 'passenger'
            }
          />
          {whose === 'captain' && car && (
            <>
              . {car.model}، {car.colour}، <span className="plate">{car.plate}</span>
            </>
          )}
        </small>
      </span>
      <span className="alarm-number">
        <PhoneNumber
          hiddenNumber={person.hiddenNumber}
          number={number}
          label={whose === 'captain' ? 'showCaptainNumber' : 'showCustomerNumber'}
          isBusy={isBusy}
          onShow={() => show(false)}
        />
        {state !== 'closed' && (
          <button
            type="button"
            className="round-call"
            disabled={!online || isBusy}
            aria-label={textOf('callNamed', { name: person.name })}
            onClick={() => show(true)}
          >
            <Icon name="call" />
          </button>
        )}
      </span>
      {failure && (
        <p className="wrong" role="alert">
          {failureText(failure)}
        </p>
      )}
    </div>
  );
}
