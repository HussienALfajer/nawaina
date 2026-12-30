// What every open page of the panel does about alarms: it says that it is here, hears of them at once, and rings.
import {
  type AlarmNews,
  leavePanel,
  type OpenAlarm,
  type StaffPerson,
  showPresence,
} from '@nawaina/api-client';
import { Icon, useOnline } from '@nawaina/web';
import { createContext, type ReactNode, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { goTo } from './address.ts';
import { allowSound, ring, ringOnce, useSound } from './bell.ts';
import { ask, hasFailed } from './request.tsx';
import { Text, textOf } from './texts.ts';

export const followsAlarms = ({ permissions }: StaffPerson) => permissions.includes('followAlarms');

/** With so many signs of life unanswered the panel cannot be reached, also when the browser believes in its line. */
const LOST_AFTER_MS = 12_000;

type Alarms = {
  open: OpenAlarm[];
  /** Asks again at once, after something was done here. */
  again: () => void;
};
const Context = createContext<Alarms>({ open: [], again: () => {} });
export const AlarmsProvider = Context.Provider;
export const useAlarms = () => useContext(Context);

export function useOpenAlarms(person: StaffPerson, onEnded: () => void) {
  const isOn = followsAlarms(person);
  const [news, setNews] = useState<AlarmNews>();
  const [isLost, setLost] = useState(false);
  const online = useOnline();
  const hasSound = useSound();
  const latest = useRef({ hasSound, onEnded });
  latest.current = { hasSound, onEnded };
  const heardAt = useRef(performance.now());
  const isHere = useRef(false);
  /** One for each open page and person. The server counts it as closed when nothing is heard of it. */
  const panelId = useRef('');

  const hear = useCallback((next: AlarmNews) => {
    heardAt.current = performance.now();
    setLost(false);
    // Two ways bring the news, and an answer may be overtaken.
    setNews((before) => (before && before.now > next.now ? before : next));
  }, []);
  const beat = useCallback(async () => {
    const answer = await ask((signal) =>
      showPresence({
        ...{
          body: { panelId: panelId.current, hasSound: latest.current.hasSound },
          query: { byItself: 'true' },
          signal,
        },
        headers: { 'Idempotency-Key': crypto.randomUUID() },
      }),
    );
    // Whoever signed out in between knows that they are out.
    if (!isHere.current) return;
    if (!hasFailed(answer)) return hear(answer);
    if (answer.problem?.code === 'signed_out') latest.current.onEnded();
    else if (performance.now() - heardAt.current > LOST_AFTER_MS) setLost(true);
  }, [hear]);

  const { id } = person;
  // biome-ignore lint/correctness/useExhaustiveDependencies: a colleague who signs in on the same page has a panel of their own
  useEffect(() => {
    if (!isOn) return;
    const mine = crypto.randomUUID();
    panelId.current = mine;
    isHere.current = true;
    heardAt.current = performance.now();
    void beat();
    const worker = new Worker(new URL('./beat.worker.ts', import.meta.url), { type: 'module' });
    worker.onmessage = () => void beat();
    const stream = new EventSource('/v1/admin/alarms/live?byItself=true');
    stream.addEventListener('state', ({ data }) => hear(JSON.parse(data)));
    const now = () => void beat();
    // The page may come back from the memory of the browser, and is here again.
    const leave = () => {
      void leavePanel({
        ...{ body: { panelId: mine }, keepalive: true },
        headers: { 'Idempotency-Key': crypto.randomUUID() },
      }).catch(() => {});
    };
    addEventListener('online', now);
    addEventListener('pageshow', now);
    addEventListener('pagehide', leave);
    return () => {
      isHere.current = false;
      worker.terminate();
      stream.close();
      removeEventListener('online', now);
      removeEventListener('pageshow', now);
      removeEventListener('pagehide', leave);
      // Whoever signs out is gone for the server already.
      leave();
      setNews(undefined);
    };
  }, [isOn, id, beat, hear]);
  // Whether it can be heard counts at once: a silent panel makes everybody ring.
  // biome-ignore lint/correctness/useExhaustiveDependencies: another sound is why it is said again
  useEffect(() => {
    if (isOn) void beat();
  }, [isOn, hasSound, beat]);
  // Any press on the page allows the sound, not only the one on the bar.
  useEffect(() => {
    if (!isOn || hasSound) return;
    const press = () => void allowSound();
    addEventListener('pointerdown', press);
    addEventListener('keydown', press);
    return () => {
      removeEventListener('pointerdown', press);
      removeEventListener('keydown', press);
    };
  }, [isOn, hasSound]);

  const open = (isOn && news?.alarms) || [];
  const rings = open.some((alarm) => alarm.rings);
  useEffect(() => {
    ring(rings && hasSound);
    return () => ring(false);
  }, [rings, hasSound]);
  // A bell that somebody tried rings once, and not again on a page that opens later.
  const bell = useRef<string | null>(undefined);
  const bellAt = news?.bellAt;
  useEffect(() => {
    if (bellAt === undefined) return;
    if (bellAt && bell.current !== undefined && bellAt !== bell.current) ringOnce();
    bell.current = bellAt;
  }, [bellAt]);
  // Seen from another tab too.
  useEffect(() => {
    if (!rings) return;
    const { title } = document;
    document.title = textOf('alarmInTitle');
    return () => {
      document.title = title;
    };
  }, [rings]);

  return { isOn, open, hasSound, isCutOff: isOn && (!online || isLost), again: () => void beat() };
}

const from = ({ side, name }: OpenAlarm) => (side === 'captain' ? textOf('captainNamed', { name }) : name);

/** Above every page, until it is dealt with. */
export function AlarmBars({
  alarms: { isOn, open, hasSound, isCutOff },
  shown,
  say,
}: {
  alarms: ReturnType<typeof useOpenAlarms>;
  /** The alarm whose own page is open. */
  shown: string | undefined;
  say: (words: ReactNode) => void;
}) {
  if (!isOn) return null;
  return (
    <div className="alarm-bars">
      {isCutOff && (
        <p className="alarm-bar" data-kind="offline" role="status">
          <Icon name="offline" />
          <span>
            <Text id="alarmsCutOff" />
          </span>
        </p>
      )}
      {!hasSound && (
        <button
          type="button"
          className="alarm-bar"
          data-kind="silent"
          onClick={async () => {
            await allowSound();
            ringOnce();
            say(<Text id="soundWorks" />);
          }}
        >
          <Icon name="voice-off" />
          <b>
            <Text id="soundIsOff" />
          </b>{' '}
          <span className="alarm-bar-go">
            <Text id="soundOn" />
          </span>
        </button>
      )}
      {open
        .filter(({ id }) => id !== shown)
        .map((alarm) => (
          <button
            key={alarm.id}
            type="button"
            className="alarm-bar"
            data-kind="alarm"
            onClick={() => goTo(`/alarms/${alarm.id}`)}
          >
            <Icon name="emergency" />
            <b role="alert">
              {alarm.ride ? (
                <Text id="alarmBarRide" values={{ from: from(alarm), ride: alarm.ride }} />
              ) : (
                <Text id="alarmBar" values={{ from: from(alarm) }} />
              )}
              {alarm.follower && (
                <small>
                  {alarm.follower.isMe ? (
                    <Text id="youFollowIt" />
                  ) : (
                    <Text id="followedBy" values={{ name: alarm.follower.name }} />
                  )}
                </small>
              )}
            </b>{' '}
            <span className="alarm-bar-go">
              <Text id="openAlarm" />
            </span>
          </button>
        ))}
    </div>
  );
}
