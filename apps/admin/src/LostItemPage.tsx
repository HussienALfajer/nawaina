import {
  type LostItemPage as Item,
  readLostItem,
  showLostItemNumber,
  writeLostItemAnswer,
  writeLostItemReturn,
} from '@nawaina/api-client';
import { Button, Icon, Notice, useOnline } from '@nawaina/web';
import { type ReactNode, useCallback, useEffect, useState } from 'react';
import { NoSuchCase } from './ComplaintPage.tsx';
import { LostState } from './ComplaintsPage.tsx';
import { useComplaints } from './complaints.ts';
import { when } from './money.tsx';
import type { OnePageProps } from './pages.ts';
import {
  Avatar,
  LoadingCards,
  NotOpened,
  NotRefreshed,
  OfflineBar,
  PhoneNumber,
  useToast,
} from './parts.tsx';
import { type Failure, failureText } from './request.tsx';
import { AGAIN_AFTER } from './rides.tsx';
import { Text, type TextId, textOf } from './texts.ts';
import { useLastAnswer } from './use-last-answer.ts';
import { useSend } from './use-send.ts';

const whyNot = (failure: Failure) =>
  failure.problem?.code === 'transition_refused' ? <Text id="somebodyWasFaster" /> : failureText(failure);

/** Something that was forgotten in a car: where it is by now, and the two whom the team calls (AC-10). */
export function LostItemPage({ id, onTitle, onEnded }: OnePageProps) {
  const read = useCallback(
    (signal: AbortSignal, byItself: boolean) =>
      readLostItem({ path: { id }, query: byItself ? { byItself: 'true' } : {}, signal }),
    [id],
  );
  const { data, at, failure, again } = useLastAnswer<Item>(read, onEnded, AGAIN_AFTER);
  const online = useOnline();
  useEffect(() => onTitle(textOf('lostItem')), [onTitle]);
  return (
    <>
      <OfflineBar at={at} />
      {data ? (
        <>
          <NotRefreshed failure={failure} onRetry={again} />
          <One item={data} again={again} onEnded={onEnded} />
        </>
      ) : failure?.problem?.code === 'not_found' ? (
        <NoSuchCase />
      ) : failure ? (
        <NotOpened failure={failure} onRetry={again} />
      ) : (
        online && <LoadingCards />
      )}
    </>
  );
}

type OneProps = { item: Item; again: () => Promise<void>; onEnded: () => void };
function One({ item, again, onEnded }: OneProps) {
  const { id, words, state, ride, customer, captain, askedAt, callAt, now } = item;
  const { answeredAt, answeredBy, returnedAt, returnedBy } = item;
  const { say, toast } = useToast();
  const list = useComplaints();
  const { send, isBusy, failure } = useSend(onEnded);
  const online = useOnline();
  const today = new Date(now);
  const at = (moment: string) => when(moment, today);
  const refresh = async () => {
    void list.again();
    await again();
  };
  const found = async (is: boolean) => {
    const body = { found: is };
    const done = await send(
      ['found', id, is],
      (options) => writeLostItemAnswer({ path: { id }, body, ...options }),
      refresh,
    );
    if (done) say(<Text id={is ? 'writtenFound' : 'writtenNotFound'} />);
    else await again();
  };
  const returned = async () => {
    const make = (options: Parameters<Parameters<typeof send>[1]>[0]) =>
      writeLostItemReturn({ path: { id }, ...options });
    if (await send(['returned', id], make, refresh)) say(<Text id="writtenReturned" />);
    else await again();
  };
  const isOpen = state === 'asked' || state === 'late';
  const byThem = (name: string | null) => name && <Text id="wroteItDown" values={{ name }} />;
  const answer = isOpen ? (
    <Text id={state === 'late' ? 'noAnswerCall' : 'awaitedUntil'} values={{ until: at(callAt) }} />
  ) : (
    <>
      <Text id={state === 'not_found' ? 'lookedAndNothing' : 'foundAndKept'} /> {answeredAt && at(answeredAt)}{' '}
      {byThem(answeredBy)}
    </>
  );
  const steps: [boolean, ReactNode, ReactNode][] = [
    [true, <Text key="1" id="wroteUs" values={{ name: customer.firstName }} />, at(askedAt)],
    [!isOpen, <Text key="2" id="answerOf" values={{ name: captain.firstName }} />, answer],
  ];
  if (state !== 'not_found') {
    const how = returnedAt ? (
      <>
        {at(returnedAt)} {byThem(returnedBy)}
      </>
    ) : (
      <Text id="notYet" />
    );
    steps.push([returnedAt !== null, <Text key="3" id="handedOver" />, how]);
  }
  return (
    <>
      <div className="ride-head">
        <LostState state={state} />
        <b className="as-written">«{words}»</b>
        <span className="quiet">
          <Text id="rideNumbered" values={{ number: ride.number }} />
          {ride.endedAt && <>، {at(ride.endedAt)}</>}
        </span>
      </div>
      <div className="ride-parts case-parts">
        <section className="ride-section" aria-labelledby="how-far">
          <h2 id="how-far">
            <Text id="howFarIsIt" />
          </h2>
          <ol className="card happened">
            {steps.map(([isOn, title, more], index) => (
              // biome-ignore lint/suspicious/noArrayIndexKey: they never change their order
              <li key={index} data-on={isOn}>
                <b>{title}</b> <small>{more}</small>
              </li>
            ))}
          </ol>
        </section>
        <section className="ride-section" aria-labelledby="call-both">
          <h2 id="call-both">
            <Text id="callBoth" />
          </h2>
          <div className="card people">
            {(['customer', 'captain'] as const).map((whose) => (
              <Person key={whose} {...{ item, whose, onEnded }} onShown={say} />
            ))}
          </div>
          {failure && <Notice kind="error">{whyNot(failure)}</Notice>}
          {isOpen && (
            <>
              <p className="quiet">
                <Text id="writeWhatTheySaid" values={{ name: captain.firstName }} />
              </p>
              <Button busy={isBusy} offline={!online} onPress={() => found(true)}>
                <Text id="saysFound" />
              </Button>
              <Button kind="secondary" busy={isBusy} offline={!online} onPress={() => found(false)}>
                <Text id="saysNotFound" />
              </Button>
            </>
          )}
          {state === 'found' && (
            <Button busy={isBusy} offline={!online} onPress={returned}>
              <Text id="returnedToOwner" />
            </Button>
          )}
        </section>
      </div>
      {toast}
    </>
  );
}

type PersonProps = {
  item: Item;
  whose: 'customer' | 'captain';
  onShown: (words: ReactNode) => void;
  onEnded: () => void;
};
/** Whose number is shown is written in the log, so it is shown only when somebody asks. */
function Person({ item, whose, onShown, onEnded }: PersonProps) {
  const { send, isBusy, failure } = useSend(onEnded);
  const [number, setNumber] = useState<string>();
  const online = useOnline();
  const { name, hiddenNumber } = item[whose];
  const show = async (toCall: boolean) => {
    let shown = number;
    if (!shown) {
      const answer = await send(whose, (options) =>
        showLostItemNumber({ path: { id: item.id }, body: { whose }, ...options }),
      );
      if (!answer) return;
      shown = answer.number;
      setNumber(shown);
    }
    if (toCall) location.assign(`tel:${shown}`);
    else onShown(<Text id="numberShown" />);
  };
  const role: TextId = whose === 'captain' ? 'captainWrites' : 'passenger';
  return (
    <div className="ride-person">
      <Avatar name={name} />
      <span>
        <b>{name}</b>
        <small>
          <Text id={role} />
        </small>
      </span>
      <span className="alarm-number">
        <PhoneNumber
          hiddenNumber={hiddenNumber}
          number={number}
          label={whose === 'captain' ? 'showCaptainNumber' : 'showCustomerNumber'}
          isBusy={isBusy}
          onShow={() => show(false)}
        />
        {hiddenNumber && (
          <button
            type="button"
            className="round-call"
            disabled={!online || isBusy}
            aria-label={textOf('callNamed', { name })}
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
