import {
  approveCorrection,
  type Correction,
  type Decisions as Decided,
  decideNonPayment,
  refuseCorrection,
  type StaffPerson,
  showReportedNumber,
  type WaitingReport,
  withdrawCorrection,
} from '@nawaina/api-client';
import { amount, Button, Icon, Nothing, Notice, Sheet, signed, useOnline } from '@nawaina/web';
import { type ReactNode, useState } from 'react';
import { LONGEST, NeedsSecond, whyNot } from './correcting.tsx';
import { useDecisions } from './decisions.ts';
import { Amount, CURRENCY_OF_SYRIA, Pair, when } from './money.tsx';
import type { PersonalPageProps } from './pages.ts';
import { Avatar, LoadingCards, NotOpened, NotRefreshed, PhoneNumber, useToast } from './parts.tsx';
import { isReason, Question } from './Question.tsx';
import { placeName } from './rides.tsx';
import { Text, type TextId, textOf } from './texts.ts';
import { useSend } from './use-send.ts';

/** Money that somebody else has to agree to, and captains who say that they were paid less (MON-15, MON-19). */
export function DecisionsTab({ person, onEnded }: PersonalPageProps) {
  const { data, failure, again } = useDecisions();
  const { say, toast } = useToast();
  const online = useOnline();
  return (
    <>
      {data ? (
        <>
          <NotRefreshed failure={failure} onRetry={again} />
          <Lists {...{ data, person, again, onEnded, say }} />
        </>
      ) : failure ? (
        <NotOpened failure={failure} onRetry={again} />
      ) : (
        online && <LoadingCards />
      )}
      {toast}
    </>
  );
}

type Shared = {
  person: StaffPerson;
  again: () => Promise<void>;
  onEnded: () => void;
  say: (words: ReactNode) => void;
};
type Open =
  | { at: 'approve'; correction: Correction }
  /** The customer paid less, or paid the price. */
  | { at: 'yes' | 'no'; report: WaitingReport };

function Lists({ data, ...shared }: Shared & { data: Decided }) {
  const { corrections, refused, reports, limit } = data;
  const [open, setOpen] = useState<Open>();
  const close = () => setOpen(undefined);
  return (
    <div className="decisions">
      <section className="ride-section">
        <h2>
          <Text id="correctionsAbove" />
        </h2>
        {corrections.map((correction) => (
          <OneCorrection
            key={correction.id}
            {...{ correction, ...shared }}
            onApprove={() => setOpen({ at: 'approve', correction })}
          />
        ))}
        {refused.map((correction) => (
          <article key={correction.id} className="card roomy decision">
            <Head correction={correction} below={<Text id="wasRefused" />} />
            <Moved correction={correction} />
            <p>{correction.reason}</p>
          </article>
        ))}
        {corrections.length === 0 && refused.length === 0 && (
          <Empty title="noCorrections" text="noCorrectionsWhat" values={{ limit: amount(limit) }} />
        )}
      </section>
      <section className="ride-section">
        <h2>
          <Text id="paidLessReports" />
        </h2>
        {reports.map((report) => (
          <OneReport
            key={report.id}
            report={report}
            person={shared.person}
            onEnded={shared.onEnded}
            onAnswer={(at) => setOpen({ at, report })}
          />
        ))}
        {reports.length === 0 && <Empty title="noReports" text="noReportsWhat" />}
      </section>
      <Sheet isOpen={open !== undefined} title={open && titleOf(open)} onClose={close}>
        {open?.at === 'approve' ? (
          <Approve key={open.correction.id} correction={open.correction} {...shared} onDone={close} />
        ) : open ? (
          <Answer
            key={open.report.id + open.at}
            report={open.report}
            said={open.at}
            {...shared}
            onDone={close}
          />
        ) : null}
      </Sheet>
    </div>
  );
}

const Empty = ({ title, text, values }: { title: TextId; text: TextId; values?: { limit: string } }) => (
  <div className="card">
    <Nothing
      picture={<Icon name="success" />}
      title={<Text id={title} />}
      text={<Text id={text} {...(values && { values })} />}
    />
  </div>
);

const nameOf = ({ captain, agent }: Correction) => captain?.name ?? agent?.name ?? '';
const kindOf = ({ kind, amount: of }: Correction): TextId =>
  kind === 'amount' ? (of > 0 ? 'isAdded' : 'isTaken') : `takesBack_${kind}`;

const Head = ({ correction, below }: { correction: Correction; below: ReactNode }) => (
  <span className="person">
    <Avatar name={nameOf(correction)} />
    <span className="two-lines">
      <b>{nameOf(correction)}</b>
      <small>{below}</small>
    </span>
  </span>
);
const Moved = ({ correction }: { correction: Correction }) => (
  <Pair
    name={
      <Text
        id={kindOf(correction)}
        values={{ ride: correction.ride?.number, complaint: correction.complaint?.number }}
      />
    }
  >
    <span className="one-line">
      <bdi dir="ltr">{signed(correction.amount)}</bdi> {CURRENCY_OF_SYRIA}
    </span>
  </Pair>
);

type OneProps = Shared & { correction: Correction; onApprove: () => void };
function OneCorrection({ correction, person, again, onEnded, say, onApprove }: OneProps) {
  const { id, by, at, reason } = correction;
  const { send, isBusy, failure } = useSend(onEnded);
  const online = useOnline();
  const isMine = by.id === person.id;
  const end = async (how: 'withdraw' | 'refuse') => {
    const make = how === 'withdraw' ? withdrawCorrection : refuseCorrection;
    const answer = await send([how, id], (options) => make({ path: { id }, ...options }), again);
    if (answer) say(<Text id={how === 'withdraw' ? 'withdrawn' : 'refusedNow'} values={{ name: by.name }} />);
  };
  const press = (words: 'agreeIt' | 'refuseIt' | 'withdrawIt', onPress: () => void, look = '') => (
    <button
      type="button"
      className={`small-button ${look}`.trim()}
      disabled={!online || isBusy}
      aria-busy={isBusy}
      onClick={onPress}
    >
      <Text id={words} />
    </button>
  );
  return (
    <article className="card roomy decision">
      <Head
        correction={correction}
        below={<Text id="askedByAt" values={{ name: by.name, when: when(at) }} />}
      />
      <Moved correction={correction} />
      <p>{reason}</p>
      {failure && <Notice kind="error">{whyNot(failure)}</Notice>}
      {isMine ? (
        <>
          <p className="quiet">
            <Text id="youAskedForIt" />
          </p>
          {person.permissions.includes('correctBalances') && (
            <div className="actions">{press('withdrawIt', () => end('withdraw'), 'plain')}</div>
          )}
        </>
      ) : person.permissions.includes('changeMoney') ? (
        <div className="actions">
          {press('agreeIt', onApprove)}
          {press('refuseIt', () => end('refuse'), 'plain')}
        </div>
      ) : (
        <p className="quiet">
          <Text id="ownerDecidesIt" />
        </p>
      )}
    </article>
  );
}

type OneReportProps = Pick<Shared, 'person' | 'onEnded'> & {
  report: WaitingReport;
  onAnswer: (at: 'yes' | 'no') => void;
};
function OneReport({ report, person, onEnded, onAnswer }: OneReportProps) {
  const { id, ride, amount: paid, commission, captain, customer } = report;
  const [number, setNumber] = useState<string>();
  const { send, isBusy, failure } = useSend(onEnded);
  const online = useOnline();
  // Whoever only changes money sees that it waits, and nothing that would be refused.
  const mayDecide = person.permissions.includes('correctBalances');
  const show = async () => {
    const answer = await send(['number', id], (options) => showReportedNumber({ path: { id }, ...options }));
    if (answer) setNumber(answer.number);
  };
  return (
    <article className="card roomy decision">
      <span className="person">
        <Avatar name={captain.name} />
        <span className="two-lines">
          <b>{captain.name}</b>
          <small>
            <Text id="rideTo" values={{ number: ride.number, to: placeName({ name: ride.to }) }} />
          </small>
        </span>
      </span>
      <Pair name={<Text id="lockedPrice" />}>{amount(ride.price - ride.waiting)}</Pair>
      {ride.waiting > 0 && (
        <Pair name={<Text id="ofWaiting" />}>
          <Amount of={ride.waiting} />
        </Pair>
      )}
      {ride.discount > 0 && (
        <Pair name={<Text id="customersDiscount" />}>
          <Amount of={-ride.discount} />
        </Pair>
      )}
      {(ride.discount > 0 || ride.waiting > 0) && (
        <Pair name={<Text id="wasDueInCash" />}>{amount(ride.cashDue)}</Pair>
      )}
      <Pair name={<Text id="hePaid" />}>{amount(paid)}</Pair>
      <Pair name={<Text id="itsCommission" />}>{amount(commission)}</Pair>
      {mayDecide ? (
        <>
          <div className="ask-first">
            <span className="two-lines">
              <b>
                <Text id="askFirst" values={{ name: customer.firstName }} />
              </b>
              <PhoneNumber
                hiddenNumber={customer.hiddenNumber}
                number={number}
                label="showCustomerNumber"
                isBusy={isBusy}
                onShow={show}
              />
            </span>
            {number ? (
              <a className="small-button plain with-icon" href={`tel:${number}`}>
                <Icon name="call" />
                <Text id="callCustomer" />
              </a>
            ) : (
              <button
                type="button"
                className="small-button plain with-icon"
                disabled={!online || isBusy}
                aria-busy={isBusy}
                onClick={show}
              >
                <Icon name="call" />
                <Text id="showToCall" />
              </button>
            )}
          </div>
          {failure && <Notice kind="error">{whyNot(failure)}</Notice>}
          <div className="actions">
            <button type="button" className="small-button" disabled={!online} onClick={() => onAnswer('yes')}>
              <Text id="heDidNotPayAll" />
            </button>
            <button
              type="button"
              className="small-button plain"
              disabled={!online}
              onClick={() => onAnswer('no')}
            >
              <Text id="heSaysHePaid" />
            </button>
          </div>
        </>
      ) : (
        <p className="quiet">
          <Text id="othersDecideIt" />
        </p>
      )}
    </article>
  );
}

function titleOf(open: Open): ReactNode {
  if (open.at === 'approve') {
    const { correction } = open;
    const { kind, amount: of, ride } = correction;
    const id = kind === 'amount' ? (of > 0 ? 'ask_add' : 'ask_take') : (`ask_${kind}` as const);
    const values = {
      ...{ name: nameOf(correction), amount: amount(Math.abs(of)), ride: ride?.number },
      complaint: correction.complaint?.number,
    };
    return <Text id={id} values={values} />;
  }
  const { commission, captain } = open.report;
  if (open.at === 'no') return <Text id="commissionStays" />;
  const values = { amount: amount(commission), name: captain.name };
  return <Text id={commission > 0 ? 'giveBackTo' : 'acceptReportOf'} values={values} />;
}

type SheetProps = Shared & { onDone: () => void };
function Approve({ correction, again, onEnded, say, onDone }: SheetProps & { correction: Correction }) {
  const { id, kind } = correction;
  const { send, isBusy, failure } = useSend(onEnded);
  const online = useOnline();
  const approve = async () => {
    const answer = await send(
      ['approve', id],
      (options) => approveCorrection({ path: { id }, ...options }),
      again,
    );
    if (!answer) return again();
    say(<Text id={kind === 'settlement' ? 'agentCorrected' : 'correctionPosted'} />);
    onDone();
  };
  return (
    <>
      <p>
        <Text
          id={kind === 'settlement' ? 'backToAgent' : kind === 'topUp' ? 'outOfBoth' : 'captainSeesAtOnce'}
        />
      </p>
      <p className="quiet">{correction.reason}</p>
      {failure && <Notice kind="error">{whyNot(failure)}</Notice>}
      <Button
        busy={isBusy}
        offline={!online}
        missing={failure?.problem?.code === 'correction_closed' && <Text id="isClosedNow" />}
        onPress={approve}
      >
        <Text id="agreeIt" />
      </Button>
    </>
  );
}

function Answer(props: SheetProps & { report: WaitingReport; said: 'yes' | 'no' }) {
  const { report, said, again, onEnded, say, onDone } = props;
  const { id, commission, captain } = report;
  const [words, setWords] = useState(() => textOf('heSaidHePaidAll'));
  const { send, isBusy, failure } = useSend(onEnded);
  const answerIt = async () => {
    const body =
      said === 'yes' ? ({ paidLess: true } as const) : { paidLess: false as const, words: words.trim() };
    const answer = await send(
      ['report', id, body],
      (options) => decideNonPayment({ path: { id }, body, ...options }),
      again,
    );
    if (!answer) return again();
    const [name = ''] = captain.name.split(' ');
    say(
      <Text
        id={
          answer.state === 'waiting'
            ? 'waitsForSecondPerson'
            : answer.state === 'accepted' && commission > 0
              ? 'commissionWentBack'
              : 'answerArrived'
        }
        values={{ name }}
      />,
    );
    onDone();
  };
  const isOld = failure?.problem?.code === 'transition_refused';
  const sending = { isBusy, failure: isOld ? undefined : failure, onGo: answerIt };
  const faster = isOld && (
    <Notice kind="error">
      <Text id="somebodyWasFaster" />
    </Notice>
  );
  if (said === 'yes') {
    return (
      <Question
        text={<Text id={commission > 0 ? 'giveBackWhat' : 'acceptReportWhat'} />}
        go={report.needsSecond ? 'askToGiveBack' : commission > 0 ? 'giveCommissionBack' : 'acceptReport'}
        {...sending}
      >
        {report.needsSecond && <NeedsSecond />}
        {faster}
      </Question>
    );
  }
  return (
    <Question
      text={<Text id="readsAsItIs" />}
      go="sendAnswer"
      missing={!isReason(words) && <Text id="writeAnswer" />}
      {...sending}
    >
      <div className="text-line">
        <textarea
          rows={3}
          aria-label={textOf('theAnswer')}
          value={words}
          onChange={(event) => setWords(event.target.value.replace(/\n/g, ' ').slice(0, LONGEST))}
        />
      </div>
      {faster}
    </Question>
  );
}
