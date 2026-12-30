import { type AgentHome, readAgentHome } from '@nawaina/api-client';
import { ask, hasFailed, useOnline } from '@nawaina/web';
import { useCallback, useEffect, useRef, useState } from 'react';

/** After the last answer, when no live line brings the news. */
const ASK_AGAIN_MS = 4_000;
/** The answer to «is it over?» must not come a moment too early. */
const AFTER_ITS_END_MS = 400;

export type Home = AgentHome;
export type Account = {
  /** `opening` until the first answer; `out` when nobody is signed in here. */
  is: 'opening' | 'failed' | 'out' | 'in';
  home?: Home;
  /** When the server said it, by the clock of this phone. */
  at: number;
  /** Nobody knows what has happened since: no network, or no answer. */
  isLost: boolean;
};

/** The present of the shop: asked for once, then told by the server, and asked for again when the line is cut. */
export function useHome() {
  const [account, setAccount] = useState<Account>({ is: 'opening', at: Date.now(), isLost: false });
  const online = useOnline();
  const isIn = account.is === 'in';
  const last = useRef('');

  /** An older answer can arrive after a newer one. It is thrown away. */
  const take = useCallback((home: Home) => {
    if (home.now < last.current) return;
    last.current = home.now;
    setAccount({ is: 'in', home, at: Date.now(), isLost: false });
  }, []);
  const ended = useCallback(() => {
    last.current = '';
    setAccount({ is: 'out', at: Date.now(), isLost: false });
  }, []);
  const again = useCallback(async () => {
    const answer = await ask((signal) => readAgentHome({ signal }));
    if (!hasFailed(answer)) take(answer);
    else if (answer.problem?.code === 'signed_out') ended();
    else {
      setAccount((before) => ({
        ...before,
        is: before.is === 'in' || before.is === 'out' ? before.is : 'failed',
        isLost: true,
      }));
    }
  }, [take, ended]);

  // The first question, and one more whenever the network returns.
  useEffect(() => {
    if (online) void again();
    else setAccount((before) => (before.is === 'opening' ? { ...before, is: 'failed' } : before));
  }, [online, again]);

  useEffect(() => {
    if (!isIn || !online) return;
    let isOver = false;
    let line: EventSource | undefined;
    let timer: ReturnType<typeof setTimeout>;
    const open = () => {
      line = new EventSource('/v1/agent/live');
      line.addEventListener('state', ({ data }) => take(JSON.parse(data) as Home));
      line.onerror = () => {
        line?.close();
        clearTimeout(timer);
        timer = setTimeout(async () => {
          await again();
          if (!isOver) open();
        }, ASK_AGAIN_MS);
      };
    };
    open();
    // A phone that was in a pocket has perhaps lost its line without a word.
    const seen = () => document.visibilityState === 'visible' && void again();
    document.addEventListener('visibilitychange', seen);
    return () => {
      isOver = true;
      clearTimeout(timer);
      line?.close();
      document.removeEventListener('visibilitychange', seen);
    };
  }, [isIn, online, take, again]);

  // The live line may be sound while one question got no answer.
  const isUnanswered = account.isLost && isIn && online;
  useEffect(() => {
    if (!isUnanswered) return;
    const timer = setInterval(() => void again(), ASK_AGAIN_MS);
    return () => clearInterval(timer);
  }, [isUnanswered, again]);

  // Nobody sends a message because time has passed.
  const { home, at } = account;
  const waiting = home
    ? [...home.topUps, ...(home.settlement ? [home.settlement] : [])].filter((one) => one.state === 'waiting')
    : [];
  const ends = waiting.map(({ endsAt }) => Date.parse(endsAt));
  const next = ends.length && home ? Math.min(...ends) - Date.parse(home.now) + at : undefined;
  useEffect(() => {
    if (!next) return;
    const timer = setTimeout(() => void again(), Math.max(0, next - Date.now()) + AFTER_ITS_END_MS);
    return () => clearTimeout(timer);
  }, [next, again]);

  return { ...account, isLost: account.isLost || !online, take, ended, again };
}

/** How long until this moment of the server, looked at every second. */
export function useLeft(endsAt: string | undefined, { home, at }: Pick<Account, 'home' | 'at'>): number {
  const [now, setNow] = useState(Date.now);
  useEffect(() => {
    if (!endsAt) return;
    setNow(Date.now());
    const timer = setInterval(() => setNow(Date.now()), 1_000);
    return () => clearInterval(timer);
  }, [endsAt]);
  if (!endsAt || !home) return 0;
  return Math.max(0, Date.parse(endsAt) - Date.parse(home.now) - (Math.max(now, at) - at));
}
