import {
  approveCorrection,
  askOtherSide,
  type ComplaintPage as Complaint,
  closeComplaint,
  readComplaintChat,
  readComplaintPage,
  refundComplaint,
  refuseCorrection,
  type StaffPerson,
  warnCaptain,
  withdrawCorrection,
} from '@nawaina/api-client';
import { amount, Button, digits, Icon, Nothing, Notice, Sheet, useOnline } from '@nawaina/web';
import { CityMap, type Point } from '@nawaina/web/map';
import { type ReactNode, useCallback, useEffect, useMemo, useState } from 'react';
import { goTo } from './address.ts';
import { Between } from './Between.tsx';
import { Due } from './ComplaintsPage.tsx';
import { useComplaints } from './complaints.ts';
import { useCorrecting } from './correcting.tsx';
import { useDecisions } from './decisions.ts';
import { inThousands } from './hand-over.tsx';
import { Amount, AmountField, CURRENCY_OF_SYRIA, Pair, when } from './money.tsx';
import { useNames } from './names.ts';
import type { OnePageProps } from './pages.ts';
import { LoadingCards, NotOpened, NotRefreshed, OfflineBar, Pill, useToast } from './parts.tsx';
import { isReason, Question, Reasons } from './Question.tsx';
import { type Failure, failureText } from './request.tsx';
import { AGAIN_AFTER, placeName } from './rides.tsx';
import { Text, type TextId, textOf } from './texts.ts';
import { useLastAnswer } from './use-last-answer.ts';
import { useSend } from './use-send.ts';

/** As many letters as the server takes. Both sides read them. */
const MOST = 300;
const MOST_IN_WARNING = 500;

const REFUSALS: Record<string, TextId> = {
  ...{ complaint_closed: 'complaintClosedNow', transition_refused: 'complaintClosedNow' },
  ...{ correction_closed: 'complaintClosedNow', own_request: 'yourOwnRequest' },
  ...{ discount_in_use: 'discountInUse', more_than_said: 'moreThanSaid' },
  ...{ not_above_due: 'notAboveDue', whole_tens: 'inWholeTens' },
};
const whyNot = (failure: Failure): ReactNode => {
  const { code = '', reason = '' } = failure.problem ?? {};
  const known = REFUSALS[reason] ?? REFUSALS[code];
  return known ? <Text id={known} /> : failureText(failure);
};

/** One complaint: what both say, the ride, and the decision that both read (AC-6 to AC-9). */
export function ComplaintPage({ id, person, onTitle, onEnded }: OnePageProps) {
  const read = useCallback(
    (signal: AbortSignal, byItself: boolean) =>
      readComplaintPage({ path: { id }, query: byItself ? { byItself: 'true' } : {}, signal }),
    [id],
  );
  const { data, at, failure, again } = useLastAnswer<Complaint>(read, onEnded, AGAIN_AFTER);
  const online = useOnline();
  const number = data?.number;
  useEffect(() => {
    if (number) onTitle(textOf('complaintNumbered', { number }));
  }, [number, onTitle]);
  return (
    <>
      <OfflineBar at={at} />
      {data ? (
        <>
          <NotRefreshed failure={failure} onRetry={again} />
          <One complaint={data} {...{ person, again, onEnded }} />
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

export const NoSuchCase = () => (
  <div className="card">
    <Nothing picture={<Icon name="attention" />} title={<Text id="noSuchCase" />} text="">
      <Button kind="secondary" onPress={() => goTo('/complaints')}>
        <Text id="toComplaints" />
      </Button>
    </Nothing>
  </div>
);

type OneProps = {
  complaint: Complaint;
  person: StaffPerson;
  again: () => Promise<void>;
  onEnded: () => void;
};
function One({ complaint, person, again, onEnded }: OneProps) {
  const { side, kind, state, isLate, customer, captain } = complaint;
  const { say, toast } = useToast();
  const list = useComplaints();
  const decisions = useDecisions();
  const changed = useCallback(async () => {
    void list.again();
    void decisions.again();
    await again();
  }, [list.again, decisions.again, again]);
  const shared = { complaint, person, onEnded, say, again: changed };
  return (
    <>
      <div className="ride-head">
        {state === 'closed' ? (
          <Pill kind="good">
            <Text id="complaintClosed" />
          </Pill>
        ) : (
          <Due {...complaint} />
        )}
        <b>
          <Text id={`complaint_${kind}`} />
        </b>
        <span className="quiet">
          {side === 'customer' ? (
            <Text id="fromCustomer" values={{ name: customer.name }} />
          ) : (
            <Text id="fromCaptain" values={{ name: captain.name }} />
          )}
        </span>
        {side === 'captain' && person.permissions.includes('suspendCustomers') && (
          <button
            type="button"
            className="small-button plain"
            onClick={() => goTo(`/customers/${complaint.customerId}`)}
          >
            <Text id="openCustomerFile" />
          </button>
        )}
      </div>
      {isLate && (
        <Notice kind="error">
          <Text
            id="ourWordIsBroken"
            values={{ name: side === 'customer' ? customer.firstName : captain.firstName }}
          />
        </Notice>
      )}
      <div className="ride-parts case-parts">
        <div className="ride-side">
          <WhatTheySay {...shared} />
          <TheRide complaint={complaint} />
          <Between
            names={{ customer: customer.firstName, captain: captain.firstName }}
            read={(options) => readComplaintChat({ path: { id: complaint.id }, ...options })}
            onEnded={onEnded}
          />
        </div>
        <Decision {...shared} />
      </div>
      {toast}
    </>
  );
}

type Shared = OneProps & { say: (words: ReactNode, isDone?: boolean) => void };

function WhatTheySay({ complaint, again, onEnded, say }: Shared) {
  const { id, side, state, words, paid, madeAt, now, asked, customer, captain } = complaint;
  const { send, isBusy, failure } = useSend(onEnded);
  const online = useOnline();
  const isCustomer = side === 'customer';
  const [one, other] = isCustomer ? [customer, captain] : [captain, customer];
  const today = new Date(now);
  const askThem = async () => {
    const answer = await send(['ask', id], (options) => askOtherSide({ path: { id }, ...options }), again);
    if (answer) say(<Text id="questionArrived" />);
    // Somebody may have been faster, and that is what the page has to show.
    else await again();
  };
  return (
    <section className="ride-section" aria-labelledby="what-they-say">
      <h2 id="what-they-say">
        <Text id="whatTheySay" />
      </h2>
      <div className="card roomy">
        <div className="talk">
          <p className="bubble quoted" data-by={isCustomer ? 'team' : 'person'}>
            <b>
              <Text id={isCustomer ? 'customerAt' : 'captainAt'} values={{ name: one.firstName }} />{' '}
              {when(madeAt, today)}
            </b>
            <span dir="auto">
              {words ?? (paid === null ? '' : <Text id="saysPaid" values={{ amount: amount(paid) }} />)}
            </span>
          </p>
          {asked?.answer && (
            <p className="bubble quoted" data-by={isCustomer ? 'person' : 'team'}>
              <b>
                <Text id={isCustomer ? 'captainAt' : 'customerAt'} values={{ name: other.firstName }} />{' '}
                {when(asked.answeredAt ?? asked.at, today)}
              </b>
              <span dir="auto">{asked.answer}</span>
            </p>
          )}
        </div>
        {!asked && state !== 'closed' && (
          <>
            <p className="quiet">
              <Text id={isCustomer ? 'captainNotAsked' : 'customerNotAsked'} />
            </p>
            {failure && <Notice kind="error">{whyNot(failure)}</Notice>}
            <button
              type="button"
              className="small-button plain"
              disabled={!online || isBusy}
              aria-busy={isBusy}
              onClick={askThem}
            >
              <Text id={isCustomer ? 'askTheCaptain' : 'askTheCustomer'} />
            </button>
          </>
        )}
        {asked && !asked.answer && (
          <p className="quiet with-sign">
            <Icon name="time" />
            <Text
              id={asked.isOver ? 'didNotAnswer' : state === 'closed' ? 'notAwaited' : 'hasTimeUntil'}
              values={{ at: when(asked.at, today), until: when(asked.until, today) }}
            />
          </p>
        )}
      </div>
    </section>
  );
}

function TheRide({ complaint }: { complaint: Complaint }) {
  const { side, ride, paid, before, own, customer, captain, now } = complaint;
  const { from, to, line, startedAt, endedAt, price, waiting, penalties, cashDue, discount, received } = ride;
  const names = useNames();
  // The page is read every few seconds, and the view must stay where somebody moved it.
  const way = JSON.stringify([from, line, to]);
  // biome-ignore lint/correctness/useExhaustiveDependencies: the same way is the same view
  const view = useMemo((): Point[] => [from, ...line, to], [way]);
  const today = new Date(now);
  const isCompleted = ride.state === 'completed';
  return (
    <section className="ride-section" aria-labelledby="the-ride">
      <h2 id="the-ride">
        <Text id="rideNumbered" values={{ number: ride.number }} />
      </h2>
      <div className="card roomy">
        <div className="ride-map case-map">
          <CityMap view={view} names={names} route={line} chosen={to} />
        </div>
        <p>
          <Text id="fromPlaceTo" values={{ from: placeName(from), to: placeName(to) }} />
        </p>
        <Pair name={<Text id="theTime" />}>
          {startedAt && endedAt ? (
            <Text id="fromTimeTo" values={{ from: when(startedAt, today), to: when(endedAt, today) }} />
          ) : (
            endedAt && when(endedAt, today)
          )}
        </Pair>
        <Pair name={<Text id="lockedPrice" />}>{amount(price - waiting)}</Pair>
        {waiting > 0 && (
          <Pair name={<Text id="ofWaiting" />}>
            <Amount of={waiting} />
          </Pair>
        )}
        {discount > 0 && (
          <Pair name={<Text id="customersDiscount" />}>
            <Amount of={-discount} />
          </Pair>
        )}
        {penalties > 0 && (
          <Pair name={<Text id="ofEarlierCaptains" />}>
            <Amount of={penalties} />
          </Pair>
        )}
        {(cashDue !== price || waiting > 0 || !isCompleted) && (
          <Pair name={<Text id="wasDueInCash" />}>
            {isCompleted ? amount(cashDue) : <Text id="nothingRideStopped" />}
          </Pair>
        )}
        {received !== null && <Pair name={<Text id="captainWroteReceived" />}>{amount(received)}</Pair>}
        {paid !== null && <Pair name={<Text id="customerSaysPaid" />}>{amount(paid)}</Pair>}
        <Pair name={<Text id={side === 'customer' ? 'beforeAboutCaptain' : 'beforeAboutCustomer'} />}>
          {before === 0 ? <Text id="noneBefore" /> : before}
        </Pair>
        <Pair
          name={
            <Text
              id="beforeOfThis"
              values={{ name: side === 'customer' ? customer.firstName : captain.firstName }}
            />
          }
        >
          {own.complaints === 0 ? (
            <Text id="noneBefore" />
          ) : own.refunds === 0 ? (
            own.complaints
          ) : (
            <Text id="beforeWithRefunds" values={{ count: own.complaints, refunds: own.refunds }} />
          )}
        </Pair>
      </div>
    </section>
  );
}

type Open = 'refund' | 'warn' | 'answer' | 'close' | 'takeBack';
const TITLES: Record<Exclude<Open, 'refund'>, TextId> = {
  ...{ warn: 'warningToCaptain', answer: 'answerToCaptain', close: 'closeWithoutAction' },
  takeBack: 'takeRefundBackTitle',
};

function Decision(shared: Shared) {
  const { complaint, person } = shared;
  const { state, side, paid, customer, refund, takenBack, warnings, now } = complaint;
  const [open, setOpen] = useState<Open>();
  const online = useOnline();
  const close = () => setOpen(undefined);
  const isCustomer = side === 'customer';
  const today = new Date(now);
  const sheet = { ...shared, onDone: close };
  const small = (words: TextId, at: Open) => (
    <button type="button" className="small-button plain" disabled={!online} onClick={() => setOpen(at)}>
      <Text id={words} />
    </button>
  );
  return (
    <section className="ride-section" aria-labelledby="the-decision">
      <h2 id="the-decision">
        <Text id="theDecision" />
      </h2>
      <div className="card roomy decision">
        {state === 'closed' ? (
          <>
            <Closed complaint={complaint} />
            {refund?.state === 'posted' &&
              (takenBack ? (
                <Notice kind="information">
                  <Text
                    id={takenBack.state === 'waiting' ? 'refundGoesBack' : 'refundWentBack'}
                    values={{ name: takenBack.by, reason: takenBack.reason }}
                  />
                </Notice>
              ) : (
                person.permissions.includes('correctBalances') && small('takeRefundBack', 'takeBack')
              ))}
          </>
        ) : state === 'waiting' && refund ? (
          <Waiting {...shared} refund={refund} />
        ) : (
          <>
            {refund?.state === 'refused' && (
              <Notice kind="information">
                <Text
                  id="refundWasRefused"
                  values={{ name: refund.second ?? '', amount: amount(refund.amount) }}
                />
              </Notice>
            )}
            {isCustomer && paid !== null && (
              <Button offline={!online} onPress={() => setOpen('refund')}>
                <Text id="refundTo" values={{ name: customer.firstName }} />
              </Button>
            )}
            {!isCustomer && (
              <Button offline={!online} onPress={() => setOpen('answer')}>
                <Text id="answerTheCaptain" />
              </Button>
            )}
            {isCustomer && (
              <Button kind="secondary" offline={!online} onPress={() => setOpen('warn')}>
                <Text id="sendWarning" />
              </Button>
            )}
            {small('closeWithout', 'close')}
          </>
        )}
        {warnings.map(({ words, by, at, readAt }) => (
          <div key={at} className="sent-warning">
            <small className="quiet">
              <Text id="warningSentBy" values={{ name: by, when: when(at, today) }} />{' '}
              {readAt ? (
                <Text id="captainReadIt" values={{ when: when(readAt, today) }} />
              ) : (
                <Text id="captainNotRead" />
              )}
            </small>
            <span dir="auto">{words}</span>
          </div>
        ))}
        {state === 'closed' && isCustomer && small('sendWarning', 'warn')}
      </div>
      <Sheet
        isOpen={open !== undefined}
        title={
          open &&
          (open === 'refund' ? (
            <Text id="howMuchBackTo" values={{ name: customer.firstName }} />
          ) : (
            <Text id={TITLES[open]} />
          ))
        }
        onClose={close}
      >
        {open === 'refund' ? (
          <Refund {...sheet} said={paid ?? 0} />
        ) : open === 'takeBack' ? (
          <TakeRefundBack {...sheet} />
        ) : (
          open && <InWords key={open} at={open} {...sheet} />
        )}
      </Sheet>
    </section>
  );
}

function Closed({ complaint }: { complaint: Complaint }) {
  const { side, refund, reason, closedBy, captain, customer } = complaint;
  const isBack = refund?.state === 'posted';
  return (
    <>
      <Pill kind="good">
        {side === 'customer' ? (
          <Text id="bothWereTold" />
        ) : (
          <Text id="onlyOneWasTold" values={{ name: captain.firstName }} />
        )}
      </Pill>
      {isBack && (
        <>
          <Pair name={<Text id="takenFrom" values={{ name: captain.firstName }} />}>
            <Amount of={-refund.amount} />
          </Pair>
          <Pair name={<Text id="discountFor" values={{ name: customer.firstName }} />}>
            <bdi dir="ltr">+{digits(refund.amount)}</bdi> {CURRENCY_OF_SYRIA}
          </Pair>
        </>
      )}
      <small className="quiet">
        {isBack && refund.second ? (
          <Text id="askedAndAgreed" values={{ name: refund.by.name, second: refund.second }} />
        ) : (
          <Text id="writtenBy" values={{ name: closedBy ?? '' }} />
        )}
      </small>
      <p className="as-written">{reason}</p>
    </>
  );
}

type WaitingProps = Shared & { refund: NonNullable<Complaint['refund']> };
/** Above the limit of one person. Whoever asked can only take it back (MON-15). */
function Waiting({ complaint, refund, person, again, onEnded, say }: WaitingProps) {
  const { send, isBusy, failure } = useSend(onEnded);
  const online = useOnline();
  const { isMe, name } = refund.by;
  const end = async (how: 'approve' | 'refuse' | 'withdraw', done: TextId) => {
    const make = { approve: approveCorrection, refuse: refuseCorrection, withdraw: withdrawCorrection }[how];
    const path = { id: refund.id };
    const answer = await send([how, refund.id], (options) => make({ path, ...options }), again);
    if (answer) say(<Text id={done} />);
    else await again();
  };
  const small = (words: TextId, onPress: () => void) => (
    <button
      type="button"
      className="small-button plain"
      disabled={!online || isBusy}
      aria-busy={isBusy}
      onClick={onPress}
    >
      <Text id={words} />
    </button>
  );
  return (
    <>
      <Pill kind="info">
        <Text id="waitsForSecondPerson" />
      </Pill>
      <p>
        <Text
          id={refund.amount > complaint.limit ? 'proposedAbove' : 'proposedToday'}
          values={{ name, amount: amount(refund.amount), limit: amount(complaint.limit) }}
        />
      </p>
      <p className="as-written">{refund.reason}</p>
      {failure && <Notice kind="error">{whyNot(failure)}</Notice>}
      {isMe ? (
        <>
          <p className="quiet">
            <Text id="youAskedForIt" />
          </p>
          {person.permissions.includes('correctBalances') &&
            small('withdrawIt', () => end('withdraw', 'withdrawn'))}
        </>
      ) : complaint.mayApprove ? (
        <>
          <Button busy={isBusy} offline={!online} onPress={() => end('approve', 'moneyWentBack')}>
            <Text id="agreeTo" values={{ amount: amount(refund.amount) }} />
          </Button>
          {small('refuseAndReturn', () => end('refuse', 'returnedToThem'))}
        </>
      ) : (
        <p className="quiet">
          <Text id="ownerOrAccountant" />
        </p>
      )}
    </>
  );
}

type SheetProps = Shared & { onDone: () => void };

/** What was really paid, never more than was said. The rest is counted, and the server counts it again. */
function Refund({ complaint, said, again, onEnded, say, onDone }: SheetProps & { said: number }) {
  const { id, ride, asked, alone, limit } = complaint;
  const due = ride.cashDue;
  const [typed, setTyped] = useState(() => digits(said));
  const [reason, setReason] = useState('');
  const { send, isBusy, failure, forgetFailure } = useSend(onEnded);
  const online = useOnline();
  const paid = Number(typed.replace(/,/g, '')) * 100;
  const back = paid - due;
  const wrong = !paid ? (
    <Text id="writeHowMuch" />
  ) : paid > said ? (
    <Text id="saidOnly" values={{ amount: amount(said) }} />
  ) : back <= 0 ? (
    <Text id="dueWasNotLess" values={{ amount: amount(due) }} />
  ) : back % 1_000 !== 0 ? (
    <Text id="inWholeTens" />
  ) : undefined;
  const second = !wrong && back > alone;
  const save = async () => {
    const body = { paid, reason: reason.trim() };
    const answer = await send(
      ['refund', id, body],
      (options) => refundComplaint({ path: { id }, body, ...options }),
      again,
    );
    if (!answer) return again();
    say(<Text id={answer.state === 'posted' ? 'moneyWentBack' : 'requestArrived'} />);
    onDone();
  };
  return (
    <>
      <p>
        <Text
          id="refundWhat"
          values={{ captain: complaint.captain.firstName, customer: complaint.customer.firstName }}
        />
      </p>
      <b>
        <Text id="reallyPaid" />
      </b>
      <AmountField
        label="reallyPaid"
        unit={CURRENCY_OF_SYRIA}
        value={typed}
        isWrong={Boolean(typed && wrong)}
        onChange={(value) => {
          setTyped(inThousands(value, 6));
          forgetFailure();
        }}
      />
      {typed && wrong && (
        <p className="wrong" role="status">
          {wrong}
        </p>
      )}
      <div>
        <Pair name={<Text id="wasDueInCash" />}>{amount(due)}</Pair>
        <Pair name={<Text id="weGiveBack" />}>{wrong ? '—' : amount(back)}</Pair>
      </div>
      {second && (
        <Notice kind="information">
          <Text
            id={back > limit ? 'needsSecond_limit' : 'needsSecond_captain'}
            values={{ limit: amount(limit) }}
          />
        </Notice>
      )}
      {!asked?.answer && !asked?.isOver && (
        <Notice kind="warning">
          <Text id={asked ? 'captainStillHasTime' : 'captainWasNotAsked'} />
        </Notice>
      )}
      <Reasons
        // With a discount the price itself was too much already, and with a penalty or a waiting it was not.
        choices={(
          [
            'why_crowded',
            ride.cashDue !== ride.price - ride.waiting ? 'why_tookMoreCash' : 'why_tookMore',
          ] as const
        ).map((one) => textOf(one))}
        own="reasonForBoth"
        most={MOST}
        reason={reason}
        onChange={setReason}
      />
      {failure && <Notice kind="error">{whyNot(failure)}</Notice>}
      <Button
        busy={isBusy}
        offline={!online}
        missing={wrong ?? (!isReason(reason) && <Text id="needsReasonOrWords" />)}
        onPress={save}
      >
        <Text id={second ? 'askForYes' : 'refundAndClose'} />
      </Button>
    </>
  );
}

type WordsProps = SheetProps & { at: 'warn' | 'answer' | 'close' };
/** What somebody reads as it was written: a warning, or why a complaint ends without money. */
function InWords({ at, complaint, again, onEnded, say, onDone }: WordsProps) {
  const { id, side } = complaint;
  const { send, isBusy, failure } = useSend(onEnded);
  const isCustomer = side === 'customer';
  const [what, reasons, go, done]: [TextId, TextId[], TextId, TextId] =
    at === 'warn'
      ? ['warningWhat', ['warn_price', 'warn_polite'], 'sendTheWarning', 'warningArrived']
      : at === 'answer'
        ? ['answerWhat', ['answer_talked', 'answer_noProof'], 'sendAndClose', 'answerToCaptainArrived']
        : ['closeWhat', ['close_noMistake', 'close_solved'], 'closeTheComplaint', 'closedAndTold'];
  const isWarning = at === 'warn';
  const save = async (reason: string) => {
    const path = { id };
    const answer = await send(
      [at, id, reason],
      (options) =>
        isWarning
          ? warnCaptain({ path, body: { words: reason }, ...options })
          : closeComplaint({ path, body: { reason }, ...options }),
      again,
    );
    if (!answer) return again();
    say(<Text id={done} />);
    onDone();
  };
  return (
    <Question
      text={<Text id={what} values={{ name: isCustomer ? textOf('theCustomer') : textOf('captain') }} />}
      reasons={reasons}
      own={isWarning || !isCustomer ? 'wordsForCaptain' : 'reasonForBoth'}
      most={isWarning ? MOST_IN_WARNING : MOST}
      go={go}
      isBusy={isBusy}
      failure={failure}
      explain={whyNot}
      onGo={save}
    />
  );
}

/** A refund that was a mistake: whole, once, and only while its discount is not used (AC-5). */
function TakeRefundBack({ complaint, again, onEnded, say, onDone }: SheetProps) {
  const [reason, setReason] = useState('');
  const { refund, alone, limit, id: complaintId, customer, captain } = complaint;
  const {
    ask: send,
    isBusy,
    failure,
  } = useCorrecting({
    ...{ onEnded, again },
    onDone: (words) => {
      say(words);
      onDone();
    },
  });
  const online = useOnline();
  const of = refund?.amount ?? 0;
  const second = of > alone;
  return (
    <>
      <p>
        <Text
          id="takeRefundBackWhat"
          values={{ amount: amount(of), customer: customer.firstName, captain: captain.firstName }}
        />
      </p>
      {second && (
        <Notice kind="information">
          <Text
            id={of > limit ? 'needsSecond_limit' : 'needsSecond_captain'}
            values={{ limit: amount(limit) }}
          />
        </Notice>
      )}
      <Reasons
        choices={(['why_wrongComplaint', 'why_wrongAmount'] as const).map((one) => textOf(one))}
        own="reasonForBoth"
        most={200}
        reason={reason}
        onChange={setReason}
      />
      {failure && <Notice kind="error">{whyNot(failure)}</Notice>}
      <Button
        kind="danger"
        busy={isBusy}
        offline={!online}
        missing={!isReason(reason) && <Text id="needsReasonOrWords" />}
        onPress={() =>
          send({ complaintId, reason: reason.trim() }, 'refundTakenBack', <Text id="waitsForSecondPerson" />)
        }
      >
        <Text id={second ? 'askToTakeBack' : 'takeRefundBack'} />
      </Button>
    </>
  );
}
