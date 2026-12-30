import type { FoundCaptain } from '@nawaina/api-client';
import { Icon, Notice, type PageChange, Pages, textOf as sharedTextOf, syrianTime } from '@nawaina/web';
import { type ReactNode, useCallback, useEffect, useRef, useState } from 'react';
import { canTopUp, HomePage } from './Home.tsx';
import { Bones } from './parts.tsx';
import { Settlement } from './Settlement.tsx';
import { CodePage, PhonePage } from './SignIn.tsx';
import { AmountPage, useTopUp, WaitPage, WhoPage } from './TopUp.tsx';
import { Text } from './texts.ts';
import { type Home, useHome } from './use-home.ts';

const ORDER = ['phone', 'code', 'home', 'who', 'amount', 'wait'] as const;
type Name = (typeof ORDER)[number];

const change = (from: string, to: string): PageChange => {
  if (from === 'code' && to === 'home') return 'starts';
  if (from === 'amount' && to === 'wait') return 'starts';
  if (from === 'wait' && to === 'home') return 'ends';
  return ORDER.indexOf(to as Name) > ORDER.indexOf(from as Name) ? 'forward' : 'back';
};

/** The button of the phone goes back inside the page, and leaves it only from its first one. */
function usePhoneBack(isDeep: boolean, onBack: () => void) {
  const back = useRef(onBack);
  back.current = onBack;
  const hasEntry = useRef(false);
  useEffect(() => {
    if (isDeep && !hasEntry.current) {
      history.pushState(null, '');
      hasEntry.current = true;
    } else if (!isDeep && hasEntry.current) {
      hasEntry.current = false;
      history.back();
    }
  });
  useEffect(() => {
    const popped = () => {
      if (!hasEntry.current) return;
      hasEntry.current = false;
      back.current();
    };
    addEventListener('popstate', popped);
    return () => removeEventListener('popstate', popped);
  }, []);
}

export function App() {
  const account = useHome();
  const { is, home, take, ended, again } = account;
  const [typed, setTyped] = useState('');
  const [isCode, setCode] = useState(false);
  const [step, setStep] = useState<'home' | 'who' | 'amount' | 'wait'>('home');
  const [number, setNumber] = useState('');
  const [captain, setCaptain] = useState<FoundCaptain>();
  const [cash, setCash] = useState('');
  const [topUpId, setTopUpId] = useState<string>();
  const topUp = useTopUp(home, topUpId);
  const ends = useReadEnds();
  const settlement = useSettlement(home);

  const toHome = useCallback(() => {
    if (step === 'wait' && topUp && topUp.state !== 'waiting') ends.read(topUp.id);
    setStep('home');
    setNumber('');
    setCash('');
  }, [step, topUp, ends.read]);
  /** What the server said, or a request to look again. */
  const news = useCallback((fresh?: Home) => (fresh ? take(fresh) : void again()), [take, again]);
  const signedOut = useCallback(() => {
    ended();
    toHome();
    setCode(false);
  }, [ended, toHome]);
  const sent = useCallback(
    (fresh: Home, { id }: { id: string }) => {
      take(fresh);
      setTopUpId(id);
      setStep('wait');
    },
    [take],
  );

  const isAllowed = home !== undefined && canTopUp(home);
  // Closed meanwhile: the home page says it, and nobody goes on taking money.
  const inside = step === 'wait' ? (topUp ? 'wait' : 'home') : isAllowed ? step : 'home';
  const name: Name = is === 'in' ? inside : isCode ? 'code' : 'phone';
  useEffect(() => {
    if (inside !== step) setStep(inside);
  }, [inside, step]);

  const back = () => {
    if (name === 'code') setCode(false);
    else if (name === 'amount') setStep('who');
    else toHome();
  };
  usePhoneBack(name !== 'home' && name !== 'phone', back);

  if (is === 'opening') return <Bones hero />;
  if (is === 'failed') {
    return (
      <main className="contents failed">
        <Notice kind="error" action={{ text: sharedTextOf('retry'), onPress: () => void again() }}>
          <Text id="notOpened" />
        </Notice>
      </main>
    );
  }

  let page: ReactNode;
  if (name === 'phone' || !home) {
    page =
      name === 'code' ? (
        <CodePage typed={typed} onBack={back} onIn={take} />
      ) : (
        <PhonePage
          start={typed}
          onSent={(value) => {
            setTyped(value);
            setCode(true);
          }}
        />
      );
  } else if (name === 'who') {
    page = (
      <WhoPage
        start={number}
        onEnded={signedOut}
        onBack={back}
        onFound={(found, value) => {
          setNumber(value);
          if (found.id !== captain?.id) setCash('');
          setCaptain(found);
          setStep('amount');
        }}
      />
    );
  } else if (name === 'amount' && captain) {
    page = (
      <AmountPage
        home={home}
        captain={captain}
        start={cash}
        onEnded={signedOut}
        onBack={back}
        onSent={sent}
      />
    );
  } else if (name === 'wait' && topUp) {
    page = (
      <WaitPage
        account={account}
        topUp={topUp}
        canTopUp={isAllowed}
        onEnded={signedOut}
        onNews={news}
        onHome={toHome}
        onAgain={(value) => {
          ends.read(topUp.id);
          setCaptain(topUp.captain);
          setCash(value);
          setStep('amount');
        }}
      />
    );
  } else {
    page = (
      <HomePage
        account={{ ...account, home }}
        onTopUp={() => setStep('who')}
        onOpen={({ id }) => {
          setTopUpId(id);
          setStep('wait');
        }}
        isRead={ends.isRead}
        settlement={settlement.waits}
        onSettlement={settlement.open}
        onEnded={signedOut}
      />
    );
  }
  return (
    <>
      {account.isLost && (
        <p className="no-line" role="status">
          <Icon name="offline" />
          <span>
            {name === 'home' && home ? (
              <Text id="offlineHome" values={{ time: syrianTime(new Date(home.now)) }} />
            ) : (
              <Text id="offlineElsewhere" />
            )}
          </span>
        </p>
      )}
      <Pages name={name} change={change}>
        {page}
      </Pages>
      {home && settlement.now && (
        <Settlement
          key={settlement.now.id}
          account={{ ...account, home }}
          settlement={settlement.now}
          isOpen={settlement.isOpen}
          onClose={settlement.close}
          onEnded={signedOut}
          onNews={news}
        />
      )}
    </>
  );
}

const KEPT = 'nawaina.read-ends';
/** What this browser remembers. Without it a line only comes back until its hour is over. */
const keptEnds = (): string[] => {
  try {
    const kept: unknown = JSON.parse(localStorage.getItem(KEPT) ?? '[]');
    return Array.isArray(kept) ? kept.map(String) : [];
  } catch {
    return [];
  }
};
/** Which refused, late and cancelled top-ups the agent has read about, so that they leave the home page. */
function useReadEnds() {
  const [ids, setIds] = useState(keptEnds);
  const read = useCallback((id: string) => {
    setIds((before) => {
      const next = [id, ...before.filter((one) => one !== id)].slice(0, 50);
      try {
        localStorage.setItem(KEPT, JSON.stringify(next));
      } catch {
        // A private window keeps nothing.
      }
      return next;
    });
  }, []);
  return { read, isRead: ({ id }: { id: string }) => ids.includes(id) };
}

/** As long as the sheet of one question needs to go before that of the next rises. */
const BETWEEN = 700;
/** The question of the office rises by itself, once. When a newer one comes, it leaves before that one rises. */
function useSettlement(home: Home | undefined) {
  const [aside, setAside] = useState<string>();
  /** The last one that waited while this page was open. What ended before is no news. */
  const [asked, setAsked] = useState<string>();
  const now = home?.settlement ?? undefined;
  const next = now?.state === 'waiting' && now.id !== asked ? now.id : undefined;
  // A finger may already be on its way to «نعم», so another amount never takes the place of the one that was read.
  useEffect(() => {
    if (!next) return;
    if (!asked) return setAsked(next);
    const timer = setTimeout(() => setAsked(next), BETWEEN);
    return () => clearTimeout(timer);
  }, [next, asked]);
  const isNews = now !== undefined && now.id === asked;
  // The sheet leaves with what it said.
  const shown = useRef<typeof now>(undefined);
  if (isNews) shown.current = now;
  // Put aside while it waited, it comes back with its end.
  const { current: last } = shown;
  const key = last && (last.state === 'waiting' ? last.id : `${last.id} ended`);
  return {
    now: last,
    isOpen: isNews && aside !== key,
    waits: isNews && now.state === 'waiting' && aside === key ? now : undefined,
    open: () => setAside(undefined),
    close: () => setAside(key),
  };
}
