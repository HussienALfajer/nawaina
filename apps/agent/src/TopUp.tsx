import {
  type AgentTopUp,
  cancelTopUp,
  type FoundCaptain,
  findCaptain,
  writeTopUp,
} from '@nawaina/api-client';
import {
  amount,
  Button,
  digits,
  failureText,
  hasFailed,
  Icon,
  Notice,
  timeLeft,
  useOnline,
  Waiting,
} from '@nawaina/web';
import { type ReactNode, useEffect, useRef, useState } from 'react';
import { cleanNumber, digitsOf, groupsOf } from './number.ts';
import { Big, CaptainCard, Head, Keys, Pair, Rate } from './parts.tsx';
import { useSend } from './request.ts';
import { Text, textOf } from './texts.ts';
import { type Account, type Home, useLeft } from './use-home.ts';

/** `0944 000 123` */
const PLACES = [4, 3, 3];
const LONGEST = 16;

type Both = { home: Home; onEnded: () => void; onBack: () => void };

export function WhoPage({
  start,
  onEnded,
  onBack,
  onFound,
}: Omit<Both, 'home'> & { start: string; onFound: (captain: FoundCaptain, typed: string) => void }) {
  const [typed, setTyped] = useState(start);
  const [isNobody, setNobody] = useState(false);
  const online = useOnline();
  const { send, isBusy, failure, forgetFailure } = useSend(onEnded);
  const number = cleanNumber(typed);
  const type = (value: string) => {
    if (isBusy) return;
    forgetFailure();
    setNobody(false);
    const next = digitsOf(value);
    const most = next.startsWith('+') || next.startsWith('00') ? LONGEST : 10;
    // Pasted from a list of contacts, a Syrian number may carry the code of the country.
    setTyped(next.length > most && cleanNumber(next) ? next : next.slice(0, most));
  };
  const look = async () => {
    if (!number || !online) return;
    const body = { number };
    const answer = await send(body, (options) => findCaptain({ body, ...options }));
    if (!answer || hasFailed(answer)) return;
    if (answer.captain) onFound(answer.captain, typed);
    else setNobody(true);
  };
  const { code, reason } = failure?.problem ?? {};
  const wrong = isNobody ? (
    <Text id="nobody" />
  ) : code === 'validation_failed' ? (
    <Text id="nobody" />
  ) : reason === 'own_number' ? (
    <Text id="ownNumber" />
  ) : code === 'lookups_used_up' ? (
    <Text id="tooManyLooks" />
  ) : (
    failure && failureText(failure)
  );
  const isAbroad = typed.startsWith('+') || typed.startsWith('00');
  const groups = isAbroad
    ? groupsOf(typed)
    : PLACES.map((length, at) => {
        const from = PLACES.slice(0, at).reduce((sum, one) => sum + one, 0);
        return typed.slice(from, from + length).padEnd(length, '·');
      });
  return (
    <>
      <Head title={<Text id="whoTitle" />} onBack={onBack} />
      <main className="contents">
        <p className="quiet">
          <Text id="whoWhat" />
        </p>
        <div className="number-box" dir="ltr" data-wrong={Boolean(wrong)}>
          <input
            // biome-ignore lint/a11y/noAutofocus: the page has only this field, and no keyboard opens
            autoFocus
            aria-label={textOf('whoNumber')}
            aria-invalid={Boolean(wrong)}
            inputMode="none"
            autoComplete="off"
            value={typed}
            onChange={(event) => type(event.target.value)}
            onKeyDown={(event) => event.key === 'Enter' && void look()}
          />
          {groups.map((group, at) => (
            <span key={`${at}`} aria-hidden="true">
              {group}
            </span>
          ))}
        </div>
        {wrong && <Notice kind="error">{wrong}</Notice>}
        <div className="fill" />
        <Keys plus={typed === ''} onPress={(change) => type(change(typed))} />
        <Button
          busy={isBusy}
          offline={!online}
          missing={number ? undefined : <Text id="wholeNumberFirst" />}
          onPress={look}
        >
          <Text id="next" />
        </Button>
      </main>
    </>
  );
}

const QUICK = [100, 200, 500, 1000];
const MOST_DIGITS = 6;
const SYP = 100;

export const waitsFor = (home: Home, captain: FoundCaptain): AgentTopUp | undefined =>
  home.topUps.find((one) => one.state === 'waiting' && one.captain.id === captain.id);

type AmountProps = Both & {
  captain: FoundCaptain;
  start: string;
  onSent: (home: Home, written: AgentTopUp) => void;
};
export function AmountPage({ home, captain, start, onEnded, onBack, onSent }: AmountProps) {
  const [typed, setTyped] = useState(start);
  const online = useOnline();
  const { send, isBusy, failure, forgetFailure } = useSend(onEnded);
  const pounds = Number(typed);
  const cash = pounds * SYP;
  const share = Math.floor((cash * home.agent.share) / 1000);
  const already = waitsFor(home, captain);
  const isTooMuch = cash > home.topUpMax;

  // The answer was lost, and the server tells us in another way that it has the amount.
  const isUnanswered = failure !== undefined && !failure.problem;
  useEffect(() => {
    if (isUnanswered && already?.amount === cash) onSent(home, already);
  }, [isUnanswered, already, cash, home, onSent]);

  const type = (value: string) => {
    if (isBusy) return;
    forgetFailure();
    setTyped(digitsOf(value).replace('+', '').replace(/^0+/, '').slice(0, MOST_DIGITS));
  };
  const missing = already ? (
    <Text id="waitsAlready" values={{ name: captain.firstName }} />
  ) : !pounds ? (
    <Text id="amountFirst" />
  ) : isTooMuch ? (
    <Text id="checkAmount" />
  ) : pounds % 10 ? (
    <Text id="endsWithZero" />
  ) : undefined;
  const write = async () => {
    if (missing || !online) return;
    const body = { captainId: captain.id, amount: cash };
    const answer = await send(body, (options) => writeTopUp({ body, ...options }));
    if (!answer || hasFailed(answer)) return;
    const written = waitsFor(answer, captain) ?? answer.topUps.find((one) => one.captain.id === captain.id);
    if (written) onSent(answer, written);
  };
  const hint: ReactNode = isTooMuch ? (
    <Notice kind="error">
      <Text id="topUpMax" values={{ amount: amount(home.topUpMax) }} />
    </Notice>
  ) : failure ? (
    <Notice kind="error">
      {failure.problem?.code === 'handover_waiting' ? (
        <Text id="waitsAlreadyWhat" />
      ) : failure.problem?.code === 'too_many_top_ups' ? (
        <Text id="tooManyTopUps" />
      ) : (
        failureText(failure)
      )}
    </Notice>
  ) : (
    <p className="quiet centred">
      {share > 0 ? (
        <Text id="yourShare" values={{ share: <b>{amount(share)}</b> }} />
      ) : (
        <Text id="writeCash" />
      )}
    </p>
  );
  return (
    <>
      <Head title={<Text id="howMuch" />} onBack={onBack} />
      <main className="contents how-much">
        <CaptainCard captain={captain} />
        <div className="cash" data-empty={!typed}>
          <input
            // biome-ignore lint/a11y/noAutofocus: the page has only this field, and no keyboard opens
            autoFocus
            aria-label={textOf('amount')}
            inputMode="none"
            autoComplete="off"
            value={typed}
            onChange={(event) => type(event.target.value)}
            onKeyDown={(event) => event.key === 'Enter' && void write()}
          />
          <b key={typed} aria-hidden="true">
            {digits(cash)}
          </b>{' '}
          <small aria-hidden="true">{amount(0).replace(/^0\s/, '')}</small>
        </div>
        <div className="quick">
          {QUICK.filter((one) => one * SYP <= home.topUpMax).map((one) => (
            <button type="button" key={one} aria-pressed={pounds === one} onClick={() => type(String(one))}>
              {digits(one * SYP)}
            </button>
          ))}
        </div>
        <div className="hint">{hint}</div>
        <div className="fill" />
        <Keys onPress={(change) => type(change(typed))} />
        <Button busy={isBusy} offline={!online} missing={missing} onPress={write}>
          <Text id="sendTo" values={{ name: captain.firstName }} />
        </Button>
      </main>
    </>
  );
}

type WaitProps = {
  account: Pick<Account, 'home' | 'at' | 'isLost'>;
  topUp: AgentTopUp;
  canTopUp: boolean;
  onEnded: () => void;
  onNews: (home?: Home) => void;
  onHome: () => void;
  /** With the same amount, or to write another one. */
  onAgain: (typed: string) => void;
};
export function WaitPage({ account, topUp, ...then }: WaitProps) {
  const { firstName: name } = topUp.captain;
  return (
    <>
      <Head title={textOf('waitTitle', { name })} onBack={then.onHome} />
      <main className="contents wait" key={topUp.state} data-state={topUp.state}>
        {topUp.state === 'waiting' ? (
          <StillWaiting account={account} topUp={topUp} {...then} />
        ) : topUp.state === 'confirmed' ? (
          <Confirmed account={account} topUp={topUp} {...then} />
        ) : (
          <Ended account={account} topUp={topUp} {...then} />
        )}
      </main>
    </>
  );
}

function StillWaiting({ account, topUp, onEnded, onNews }: WaitProps) {
  const { captain } = topUp;
  const left = useLeft(topUp.endsAt, account);
  const online = useOnline();
  const { send, isBusy, failure } = useSend(onEnded);
  const cancel = async () => {
    const path = { id: topUp.id };
    const answer = await send(path, (options) => cancelTopUp({ path, ...options }));
    // Somebody else was faster: the present says who.
    if (answer) onNews(hasFailed(answer) ? undefined : answer);
  };
  return (
    <>
      <div className="centre">
        <span className="quiet">
          {captain.firstName} {captain.lastName}، {captain.model}، <bdi>{captain.plate}</bdi>
        </span>
        <Big of={topUp.amount} />
      </div>
      {account.isLost ? (
        <Notice kind="warning">
          <Text id="unknown" />
        </Notice>
      ) : (
        <Waiting>
          <Text id="waiting" />
        </Waiting>
      )}
      <div className="card">
        <b>
          <Text id="tellHim" />
        </b>
        <p>
          <Text id="tellHimWhat" values={{ amount: digits(topUp.amount) }} />
        </p>
        <dl>
          <Pair name={<Text id="endsAfter" />}>{timeLeft(left)}</Pair>
        </dl>
      </div>
      {failure && failure.problem?.code !== 'handover_over' && (
        <Notice kind="error">{failureText(failure)}</Notice>
      )}
      <div className="fill" />
      <p className="quiet centred">
        <Text id={account.isLost ? 'takeNothing' : 'goOn'} />
      </p>
      <Button kind="secondary" busy={isBusy} offline={!online} onPress={cancel}>
        <Text id="cancel" />
      </Button>
    </>
  );
}

function Confirmed({ account: { home }, topUp, onHome }: WaitProps) {
  const owes = home?.owes ?? 0;
  return (
    <>
      <div className="centre">
        <span className="seal good">
          <Icon name="check" />
        </span>
        <h2>
          <Text id="confirmed" values={{ name: topUp.captain.firstName }} />
        </h2>
        <p role="status">
          <Text id="confirmedWhat" values={{ amount: amount(topUp.amount) }} />
        </p>
      </div>
      <dl className="card">
        <Pair name={<Text id="tookFrom" />}>{amount(topUp.amount)}</Pair>
        <Pair name={<Text id="lineShare" values={{ rate: <Rate of={topUp.shareRate} /> }} />}>
          {amount(topUp.share)}
        </Pair>
        <div className="rule" />
        <Pair name={<Text id={owes < 0 ? 'owedNow' : 'owesNow'} />}>
          <span className="large">{amount(Math.abs(owes))}</span>
        </Pair>
      </dl>
      <div className="fill" />
      <Button onPress={onHome}>
        <Text id="done" />
      </Button>
    </>
  );
}

function Ended({ topUp, canTopUp, onHome, onAgain }: WaitProps) {
  const { state, captain } = topUp;
  const isLate = state === 'expired';
  const title =
    state === 'declined' ? 'declined' : isLate ? 'expired' : canTopUp ? 'cancelled' : 'cancelledByOffice';
  const what = !canTopUp ? 'endedForGood' : state === 'declined' ? 'declinedWhat' : 'endedWhat';
  return (
    <>
      <div className="centre">
        <span className="seal">
          <Icon name={isLate ? 'time' : 'information'} />
        </span>
        <h2>
          <Text id={title} values={{ name: captain.firstName }} />
        </h2>
        <p role="status">
          <Text id={what} values={{ amount: amount(topUp.amount) }} />
        </p>
      </div>
      <CaptainCard captain={captain}>{amount(topUp.amount)}</CaptainCard>
      <div className="fill" />
      {canTopUp && (
        <Button onPress={() => onAgain(isLate ? String(topUp.amount / SYP) : '')}>
          <Text id={isLate ? 'sendAgain' : 'writeAgain'} />
        </Button>
      )}
      <Button kind={canTopUp ? 'quiet' : 'secondary'} onPress={onHome}>
        <Text id="gaveBack" />
      </Button>
    </>
  );
}

/** The hand-over as it is now, or as it was last seen: after an hour the server does not tell it any more. */
export function useTopUp(home: Home | undefined, id: string | undefined): AgentTopUp | undefined {
  const seen = useRef<AgentTopUp>(undefined);
  const now = home?.topUps.find((one) => one.id === id);
  if (now) seen.current = now;
  return seen.current?.id === id ? seen.current : undefined;
}
