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
  const settlement = useSettlement(home);

  const toHome = useCallback(() => {
    setStep('home');
    setNumber('');
    setCash('');
  }, []);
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
        settlement={settlement.now?.state === 'waiting' && !settlement.isOpen ? settlement.now : undefined}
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

/** The question of the office rises by itself, once, and stays until its end was read. */
function useSettlement(home: Home | undefined) {
  const [aside, setAside] = useState<string>();
  /** The last one that waited while this page was open. What ended before is no news. */
  const [asked, setAsked] = useState<string>();
  const now = home?.settlement ?? undefined;
  if (now?.state === 'waiting' && asked !== now.id) setAsked(now.id);
  const isNews = now !== undefined && now.id === asked;
  // Put aside while it waited, it comes back with its end.
  const key = now && (now.state === 'waiting' ? now.id : `${now.id} ended`);
  return {
    now: isNews ? now : undefined,
    isOpen: isNews && aside !== key,
    open: () => setAside(undefined),
    close: () => setAside(key),
  };
}
