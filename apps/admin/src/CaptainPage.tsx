import {
  type AccountLine,
  type BalanceLine,
  type CaptainAccount,
  type CaptainFile,
  type CaptainHistory,
  type CaptainPaper,
  cancelPayout,
  readCaptain,
  readCaptainAccount,
  readCaptainHistory,
  type StaffPerson,
  showCaptainNumber,
  writePayout,
} from '@nawaina/api-client';
import {
  amount,
  Button,
  dayAndMonth,
  digits,
  Icon,
  Nothing,
  Notice,
  Sheet,
  syrianDay,
  syrianTime,
  useOnline,
} from '@nawaina/web';
import { useCallback, useEffect, useState } from 'react';
import privateCar from '../../../packages/mobile/cars/private.webp';
import taxi from '../../../packages/mobile/cars/taxi.webp';
import { goTo, useAddress } from './address.ts';
import {
  CaptainState,
  mayDecide,
  type PaperKind,
  paperName,
  printedDay,
  since,
  standsOn,
  timeToAnswer,
} from './captains.tsx';
import { Adjust, secondFor, TakeBack } from './correcting.tsx';
import { newerPaper, useDeciding } from './deciding.tsx';
import { CountedCash, HandOver } from './hand-over.tsx';
import { LostPhone } from './LostPhone.tsx';
import {
  Amount,
  BalanceState,
  Big,
  Calculation,
  CapSoFar,
  lastFreeDay,
  Pair,
  Percent,
  StatementOf,
} from './money.tsx';
import { PaperViewer } from './PaperViewer.tsx';
import type { OnePageProps } from './pages.ts';
import {
  Avatar,
  Chips,
  LoadingCards,
  LoadingTable,
  NotOpened,
  NotRefreshed,
  OfflineBar,
  PhoneNumber,
  Pill,
  TableOf,
  useToast,
} from './parts.tsx';
import { failureText } from './request.tsx';
import { AGAIN_AFTER, counted } from './rides.tsx';
import { isText, Text, textOf } from './texts.ts';
import { type LastAnswer, useLastAnswer } from './use-last-answer.ts';
import { useSend } from './use-send.ts';

/** Who drives, with which car, how it stands, and who let them in (F037, F082). */
export function CaptainPage({ id, person, onEnded }: OnePageProps) {
  const send = useCallback((signal: AbortSignal) => readCaptain({ path: { id }, signal }), [id]);
  const { data, at, failure, again } = useLastAnswer<CaptainFile>(send, onEnded);
  const online = useOnline();
  return (
    <>
      <OfflineBar at={at} />
      {data ? (
        <>
          <NotRefreshed failure={failure} onRetry={again} />
          <Captain
            captain={data}
            isReviewer={person.permissions.includes('reviewCaptains')}
            person={person}
            again={again}
            onEnded={onEnded}
          />
        </>
      ) : failure?.problem?.code === 'not_found' ? (
        <div className="card">
          <Nothing
            picture={<Icon name="captain" />}
            title={<Text id="noSuchCaptain" />}
            text={<Text id="noSuchCaptainWhat" />}
          >
            <Button kind="secondary" onPress={() => goTo('/captains?show=all')}>
              <Text id="toCaptains" />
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

type Tab = 'overview' | 'hisPapers' | 'balance' | 'hisHistory';
const words = {
  overview: 'overview',
  hisPapers: 'hisPapers',
  balance: 'hisBalance',
  hisHistory: 'hisHistory',
} as const;
const seesMoney = ({ permissions }: StaffPerson) =>
  permissions.includes('readMoney') || permissions.includes('correctBalances');
/** From «المال» the page opens on the balance. */
const useTab = (person: StaffPerson) => {
  const { searchParams } = useAddress();
  return useState<Tab | undefined>(
    searchParams.get('show') === 'balance' && seesMoney(person) ? 'balance' : undefined,
  );
};
type TabsProps = { tabs: Tab[]; chosen: Tab; onChoose: (tab: Tab) => void };
const Tabs = ({ tabs, chosen, onChoose }: TabsProps) => (
  <div className="file-tabs">
    <Chips
      label={textOf('captainFile')}
      choices={tabs.map((value) => ({ value, words: <Text id={words[value]} /> }))}
      chosen={chosen}
      onChoose={onChoose}
    />
  </div>
);
type Props = {
  captain: CaptainFile;
  isReviewer: boolean;
  person: StaffPerson;
  again: () => Promise<void>;
  onEnded: () => void;
};

/** Papers, a suspension and what happened are asked for only by whoever may see them. */
const Captain = (props: Props) => (props.isReviewer ? <Reviewed {...props} /> : <Seen {...props} />);

/** For whoever may not open papers. */
function Seen(props: Props) {
  const { captain, person, onEnded } = props;
  const [chosen, setTab] = useTab(person);
  const hasMoney = seesMoney(person);
  return (
    <Head
      {...props}
      showing={
        <>
          {hasMoney && (
            <Tabs tabs={['overview', 'balance']} chosen={chosen ?? 'overview'} onChoose={setTab} />
          )}
          {hasMoney && chosen === 'balance' ? (
            <HisBalance captain={captain} person={person} onEnded={onEnded} />
          ) : (
            <Overview captain={captain} />
          )}
        </>
      }
    />
  );
}

function Reviewed(props: Props) {
  const { captain, person, onEnded } = props;
  const { id, name } = captain;
  const toHistory = useCallback((signal: AbortSignal) => readCaptainHistory({ path: { id }, signal }), [id]);
  const history = useLastAnswer<CaptainHistory>(toHistory, onEnded);
  const { data } = history;
  const readings = [props.again, history.again] as const;
  // biome-ignore lint/correctness/useExhaustiveDependencies: the array is new each time, what is in it is not
  const again = useCallback(() => Promise.all(readings.map((read) => read())), readings);
  const deciding = useDeciding({ person, onEnded, again, today: data?.today });
  const [chosen, setTab] = useTab(person);
  const waits = data?.papers.some(({ newer }) => newer?.state === 'sent');
  // Whoever comes while a newer paper waits comes for it. Later the tab stays where it is.
  useEffect(() => {
    if (waits) setTab((now) => now ?? 'hisPapers');
  }, [waits]);
  const tab = chosen ?? 'overview';
  const suspension = data?.suspension;
  const ended = data?.papers.filter(({ daysLeft }) => daysLeft !== null && daysLeft < 0) ?? [];
  const action =
    !data || captain.isGone ? null : !suspension ? (
      <button
        type="button"
        className="small-button danger"
        onClick={() => {
          const kinds = ended.map(({ kind }) => kind as PaperKind);
          deciding.show({ at: 'suspend', captain: { id, name }, ended: kinds });
        }}
      >
        <Text id="suspendHim" />
      </button>
    ) : mayDecide(suspension, person) ? (
      <button
        type="button"
        className="small-button"
        onClick={() => deciding.show({ at: 'restore', suspension })}
      >
        <Text id="restoreHim" />
      </button>
    ) : null;
  return (
    <Head
      {...props}
      action={action}
      showing={
        <>
          {deciding.meanwhile}
          {suspension && (
            <Notice kind="warning">
              <Text id="reasonAsRead" values={{ reason: suspension.reason }} />
              {suspension.appeal && !mayDecide(suspension, person) && (
                <>
                  {' '}
                  <Text id="nowWithOwner" values={{ time: timeToAnswer(suspension.appeal) }} />
                </>
              )}
            </Notice>
          )}
          <Tabs
            tabs={['overview', 'hisPapers', ...(seesMoney(person) ? ['balance' as const] : []), 'hisHistory']}
            chosen={tab}
            onChoose={setTab}
          />
          {tab === 'overview' ? (
            <Overview captain={captain} />
          ) : tab === 'balance' ? (
            <HisBalance captain={captain} person={person} onEnded={onEnded} />
          ) : (
            <File {...{ captain, tab, history, deciding, onEnded }} reader={person.name} />
          )}
          {deciding.sheet}
        </>
      }
    />
  );
}

type HeadProps = Props & { action?: React.ReactNode; showing: React.ReactNode };
function Head({ captain, person, action, showing, onEnded }: HeadProps) {
  const [number, setNumber] = useState<string>();
  const { send, isBusy, failure } = useSend(onEnded);
  const { say, toast } = useToast();
  const { id, name } = captain;
  const show = async () => {
    const answer = await send('number', (options) => showCaptainNumber({ path: { id }, ...options }));
    if (!answer) return;
    setNumber(answer.number);
    say(<Text id="numberShown" />);
  };
  return (
    <>
      <div className="ride-head person-head">
        <Avatar name={name} />
        <b>{name}</b>
        <span className="quiet">
          <bdi>{captain.number}</bdi>، {since(captain.since)}
        </span>
        {!captain.isGone && <CaptainState state={captain.state} />}
        <PhoneNumber
          hiddenNumber={captain.hiddenNumber}
          number={number}
          label="showNumberOfCaptain"
          isBusy={isBusy}
          onShow={show}
        />
        {action}
      </div>
      {failure && <Notice kind="error">{failureText(failure)}</Notice>}
      {showing}
      {/* Whoever may do it for a customer on the phone may do it for a captain. */}
      {!captain.isGone && person.permissions.includes('suspendCustomers') && (
        <LostPhone side="captain" {...{ id, say, onEnded }} />
      )}
      {toast}
    </>
  );
}

function Overview({ captain }: { captain: CaptainFile }) {
  const { model, plate, colour, vehicleType, rides, activatedBy, since: at, sameCar } = captain;
  const pair = (label: React.ReactNode, value: React.ReactNode) => (
    <p className="pair">
      <span>{label}</span> <b>{value}</b>
    </p>
  );
  return (
    <div className="two-cards">
      {!captain.isGone && (
        <div className="card roomy car-card">
          <img src={vehicleType === 'taxi' ? taxi : privateCar} alt="" />
          <b>{model}</b>
          <bdi className="car-plate">{plate}</bdi>
          <small className="quiet">
            {vehicleType === 'taxi' ? (
              <Text id="yellowTaxi" />
            ) : (
              <Text id="privateWithPermit" values={{ colour }} />
            )}
          </small>
        </div>
      )}
      <div className="card roomy">
        {pair(<Text id="hisRides" />, rides)}
        {pair(
          <Text id="activatedBy" />,
          <Text
            id="byAndWhen"
            values={{ name: activatedBy ?? textOf('onServer'), when: syrianDay(new Date(at)) }}
          />,
        )}
        {pair(
          <Text id="sharesCar" />,
          sameCar.length ? sameCar.map(({ name }) => name).join('، ') : <Text id="nobody" />,
        )}
      </div>
    </div>
  );
}

type BalanceProps = { captain: CaptainFile; person: StaffPerson; onEnded: () => void };
/** What they have with us, every line that made it so, and what the team may do about it. */
function HisBalance({ captain, person, onEnded }: BalanceProps) {
  const { id, name } = captain;
  const send = useCallback(
    (signal: AbortSignal, byItself: boolean) =>
      readCaptainAccount({ path: { id }, query: byItself ? { byItself: 'true' } : {}, signal }),
    [id],
  );
  // Somebody stands at the counter with the cash in their hand, and says yes on their phone.
  const { data, at, failure, again } = useLastAnswer<CaptainAccount>(send, onEnded, AGAIN_AFTER);
  const [open, setOpen] = useState<'adjust' | 'pay'>();
  const { say, toast } = useToast();
  const online = useOnline();
  if (!data || !at) {
    return failure ? <NotOpened failure={failure} onRetry={again} /> : online ? <LoadingCards /> : null;
  }
  const [first = name] = name.split(' ');
  const mayCorrect = person.permissions.includes('correctBalances');
  const mayPay = person.permissions.includes('changeMoney');
  const most = data.refund?.most ?? 0;
  const close = () => setOpen(undefined);
  const { alone, limit } = data;
  /** Somebody has asked to take this line back, and nobody has said yes. */
  const waitsForYes = ({ handoverId, ride, takesBack }: BalanceLine) =>
    !takesBack &&
    data.waiting.some((one) =>
      handoverId ? one.handoverId === handoverId : ride && one.ride?.id === ride.id,
    );
  const done = (words: React.ReactNode) => {
    close();
    say(words);
  };
  return (
    <>
      <NotRefreshed failure={failure} onRetry={again} />
      <div className="account">
        <div className="account-side">
          <HandOver
            kind="payout"
            handover={data.payout}
            who={first}
            now={data.now}
            readAt={at}
            mayCancel={mayPay}
            cancel={(payout, options) => cancelPayout({ path: { id: payout }, ...options })}
            {...{ again, onEnded }}
          />
          <div className="card roomy">
            <span className="quiet">
              <Text id="hisBalanceNow" />
            </span>
            <Big of={data.balance} />
            {data.standing && <BalanceState balance={data.balance} state={data.standing.state} />}
            {data.standing?.state === 'free' ? (
              <Pair name={<Text id="theCommission" />}>
                {data.standing.freeUntil ? (
                  <Text
                    id="isFreeUntil"
                    values={{ date: dayAndMonth(lastFreeDay(data.standing.freeUntil)) }}
                  />
                ) : (
                  <Text id="isFreeNow" />
                )}
              </Pair>
            ) : (
              data.caps && (
                <>
                  <CapSoFar name="commissionToday" {...data.caps.day} />
                  <CapSoFar name="commissionThisMonth" {...data.caps.month} />
                  {data.standing && (
                    <Pair name={<Text id="ordersStopAt" />}>
                      <Amount of={-data.standing.margin} />
                    </Pair>
                  )}
                </>
              )
            )}
          </div>
          {/* Nobody is left to receive anything. A wrong line can still be taken back. */}
          {(mayCorrect || mayPay) && !captain.isGone && (
            <div className="card roomy">
              <b>
                <Text id="changeHisBalance" />
              </b>
              <div className="actions">
                {mayCorrect && (
                  <button type="button" className="small-button plain" onClick={() => setOpen('adjust')}>
                    <Text id="addOrTake" />
                  </button>
                )}
                {mayPay && (
                  <button
                    type="button"
                    className="small-button plain"
                    disabled={most === 0 || data.payout?.state === 'waiting'}
                    onClick={() => setOpen('pay')}
                  >
                    <Text id="payHimBack" />
                  </button>
                )}
              </div>
              <p className="quiet small">
                {most > 0 ? (
                  <Text id="canBeReturned" values={{ amount: amount(most) }} />
                ) : (
                  <Text id="nothingToReturn" />
                )}{' '}
                {mayPay && <Text id="topUpInOffice" />}
              </p>
            </div>
          )}
        </div>
        <StatementOf<AccountLine>
          first={data}
          readOlder={(before, signal) => readCaptainAccount({ path: { id }, query: { before }, signal })}
          onEnded={onEnded}
          titleOf={(line) => <LineTitle line={line} />}
          below={(line) => (
            <>
              {line.ride &&
                (line.takesBack ? (
                  line.ride.to && <>، {line.ride.to}</>
                ) : (
                  <Text
                    id="commissionFrom"
                    values={{ rate: <Percent of={line.ride.rate} />, price: digits(line.ride.price) }}
                  />
                ))}
              {line.about && <>، {line.about.complaint ?? line.about.ride}</>}
              {waitsForYes(line) && (
                <>
                  ، <Text id="takingBackWaitsShort" />
                </>
              )}
            </>
          )}
          movedBy={({ amount: of }) => of}
          details={(line) => <LineDetails line={line} />}
          actions={(line, closeLine) => {
            const { kind, ride, handoverId, isTakenBack } = line;
            const waits = waitsForYes(line);
            return (
              <>
                {ride && !line.takesBack && line.isMarked && (
                  <Notice
                    kind="warning"
                    {...(person.permissions.includes('readRides') && {
                      action: { text: <Text id="openRide" />, onPress: () => goTo(`/rides/${ride.id}`) },
                    })}
                  >
                    <Text id="rideIsMarked" />
                  </Notice>
                )}
                {isTakenBack ? (
                  <Notice kind="information">
                    <Text id={ride ? 'commissionGone' : 'lineGone'} />
                  </Notice>
                ) : waits ? (
                  <Notice kind="information">
                    <Text id="takingBackWaits" />
                  </Notice>
                ) : (
                  (kind === 'topUp' || kind === 'payout') &&
                  handoverId &&
                  mayPay &&
                  mayCorrect && (
                    <TakeBack
                      {...{ kind, handoverId, limit, onEnded, again }}
                      // An older page was read before what somebody corrected since.
                      second={line.needsSecond ?? secondFor(Math.abs(line.amount), data, 'captain')}
                      onDone={(words) => {
                        closeLine();
                        done(words);
                      }}
                    />
                  )
                )}
              </>
            );
          }}
          after="balanceAfter"
          nothing={<Text id="noLines" />}
          nothingWhat={<Text id="noLinesWhat" />}
        >
          <Text id="linesStay" />
        </StatementOf>
      </div>
      <Sheet
        isOpen={open !== undefined}
        title={
          open && (
            <Text
              id={open === 'adjust' ? 'balanceOf' : 'howMuchTo'}
              values={{ name: open === 'adjust' ? name : first }}
            />
          )
        }
        onClose={close}
      >
        {open === 'adjust' ? (
          <Adjust captainId={id} {...{ alone, limit, onEnded, again }} onDone={done} />
        ) : open === 'pay' ? (
          <PayOut captainId={id} {...{ most, onEnded, again }} onSent={close} />
        ) : null}
      </Sheet>
      {toast}
    </>
  );
}

function LineTitle({ line: { kind, shop, ride, takesBack, amount: of } }: { line: BalanceLine }) {
  switch (takesBack) {
    case 'topUp':
      return <Text id="tookBackTopUpFrom" values={{ shop }} />;
    case 'payout':
      return <Text id="tookBackPayout" />;
    case 'commission':
      return <Text id="gaveCommissionBack" />;
    case 'refund':
      return <Text id="tookRefundBack" />;
  }
  if (ride?.to) return ride.to;
  if (kind === 'topUp') return <Text id="topUpFrom" values={{ shop }} />;
  if (kind === 'commission') return <Text id="commissionOfRide" />;
  if (kind === 'payout') return <Text id="gaveFromBalance" />;
  if (kind === 'refund') return <Text id="refundedToCustomer" />;
  if (kind === 'discount') return <Text id="discountAdded" />;
  if (kind === 'penalty') return <Text id={of > 0 ? 'penaltyReachedHim' : 'penaltyWentOn'} />;
  return <Text id={of > 0 ? 'addedToBalance' : 'tookFromBalance'} />;
}

function LineDetails({ line }: { line: BalanceLine }) {
  const { kind, amount: of, shop, ride, takesBack, reason, by, approvedBy, about } = line;
  if (ride && !takesBack) return <Calculation ride={ride} />;
  return (
    <>
      <Pair name={<Text id={kind === 'topUp' ? 'paidCash' : kind === 'payout' ? 'gotCash' : 'theAmount'} />}>
        {kind === 'topUp' || kind === 'payout' ? amount(Math.abs(of)) : <Amount of={of} />}
      </Pair>
      {kind === 'topUp' && shop && <Pair name={<Text id="whoTookIt" />}>{shop}</Pair>}
      {ride && <Pair name={<Text id="aRide" />}>{ride.to ?? <Text id="unnamedPlace" />}</Pair>}
      {about && <Pair name={<Text id="aRide" />}>{about.ride}</Pair>}
      {about?.complaint && <Pair name={<Text id="complaint" />}>{about.complaint}</Pair>}
      {reason && <Pair name={<Text id="reason" />}>{reason}</Pair>}
      {by && <Pair name={<Text id={kind === 'payout' ? 'whoGaveIt' : 'whoWroteIt'} />}>{by}</Pair>}
      {approvedBy && <Pair name={<Text id="whoApprovedIt" />}>{approvedBy}</Pair>}
    </>
  );
}

type PayOutProps = {
  captainId: string;
  most: number;
  again: () => Promise<void>;
  onSent: () => void;
  onEnded: () => void;
};
/** Only what they paid in themselves and did not use (CAP-25). */
function PayOut({ captainId, most, again, onSent, onEnded }: PayOutProps) {
  const { send, isBusy, failure, forgetFailure } = useSend(onEnded);
  const save = async (counted: number) => {
    const answer = await send(
      ['payOut', captainId, counted],
      (options) => writePayout({ path: { id: captainId }, body: { amount: counted }, ...options }),
      again,
    );
    if (answer) onSent();
    // What was refused is explained by how the balance stands now.
    else await again();
  };
  return (
    <CountedCash
      most={most}
      context={<Text id="canBeReturned" values={{ amount: amount(most) }} />}
      first="countTogether"
      go="sendToCaptain"
      refusals={{ more_than_refundable: 'moreThanPossible', handover_waiting: 'captainWaitsAlready' }}
      {...{ isBusy, failure }}
      onTyped={forgetFailure}
      onSend={save}
    />
  );
}

type FileProps = {
  captain: CaptainFile;
  tab: 'hisPapers' | 'hisHistory';
  history: LastAnswer<CaptainHistory>;
  deciding: ReturnType<typeof useDeciding>;
  reader: string;
  onEnded: () => void;
};
/** Papers and what happened, for whoever may open papers. */
function File({ captain, tab, history, deciding, reader, onEnded }: FileProps) {
  const { data, failure, again } = history;
  const { say, show } = deciding;
  const [opened, setOpened] = useState<CaptainPaper>();
  const online = useOnline();
  if (!data) {
    return failure ? <NotOpened failure={failure} onRetry={again} /> : online ? <LoadingTable /> : null;
  }
  const open = (paper: CaptainPaper) => {
    if (!online) return say(<Text id="offlinePapers" />, false);
    setOpened(paper);
  };
  const dayOf = (at: string) => syrianDay(new Date(at));
  if (tab === 'hisHistory') {
    return (
      <>
        <NotRefreshed failure={failure} onRetry={again} />
        <TableOf
          look="history-table"
          label={textOf('hisHistory')}
          columns={(['happenedWhen', 'happenedWho', 'happenedWhat'] as const).map((one) => textOf(one))}
          rows={data.events.map(({ id: line, at, who, action, document, words }) => {
            const sentence = `did_${action}`;
            const paper = document && `paper_${document}`;
            return {
              id: line,
              cells: [
                <time key="at" dateTime={at} dir="ltr">
                  {dayOf(at)} {syrianTime(new Date(at))}
                </time>,
                who,
                isText(sentence) ? (
                  <Text
                    key="what"
                    id={sentence}
                    values={{ document: paper && isText(paper) ? textOf(paper) : document, words }}
                  />
                ) : (
                  action
                ),
              ],
            };
          })}
          icon="log"
          nothing={<Text id="noHistoryOfCaptain" />}
          isLoading={false}
        />
      </>
    );
  }
  const record = data.papers.find(({ kind }) => kind === 'criminalRecord');
  return (
    <>
      <NotRefreshed failure={failure} onRetry={again} />
      <TableOf
        look="people-table file-table"
        label={textOf('hisPapers')}
        columns={[textOf('paper'), textOf('ends'), textOf('acceptedBy'), textOf('state'), '']}
        rows={data.papers
          .filter((paper) => paper !== record)
          .map((paper) => ({
            id: paper.id,
            cells: [
              <b key="name">{paperName(paper.kind)}</b>,
              paper.date ? (
                <bdi key="ends">{printedDay(paper.date)}</bdi>
              ) : (
                <Text key="ends" id="endsNever" />
              ),
              <Text
                key="by"
                id="byAndWhen"
                values={{ name: paper.acceptedBy, when: dayOf(paper.acceptedAt) }}
              />,
              <StateNow key="state" paper={paper} />,
              paper.newer?.state === 'sent' ? (
                <button
                  key="open"
                  type="button"
                  className="small-button"
                  aria-label={textOf('reviewNewerOf', { paper: paperName(paper.kind) })}
                  onClick={() =>
                    paper.newer &&
                    show(newerPaper({ id: captain.id, name: captain.name }, paper.kind, paper.newer, captain))
                  }
                >
                  <Text id="reviewNewer" />
                </button>
              ) : (
                paper.hasPicture && (
                  <button
                    key="open"
                    type="button"
                    className="small-button plain"
                    aria-label={textOf('openPaperOf', { paper: paperName(paper.kind) })}
                    onClick={() => open(paper)}
                  >
                    <Text id="openPaper" />
                  </button>
                )
              ),
            ],
          }))}
        icon="document"
        nothing={<Text id="noPapers" />}
        nothingWhat={<Text id="noPapersWhat" />}
        isLoading={false}
      />
      {record && (
        <p className="quiet small">
          <Text id="recordErased" values={{ name: record.acceptedBy, when: dayOf(record.acceptedAt) }} />
        </p>
      )}
      <Sheet
        isOpen={opened !== undefined}
        title={opened && paperName(opened.kind)}
        onClose={() => setOpened(undefined)}
      >
        {opened && (
          <PaperViewer
            id={opened.id}
            kind={opened.kind}
            of={standsOn(opened.kind, captain.name, captain)}
            reader={reader}
            onEnded={onEnded}
            onGone={() => {
              setOpened(undefined);
              again();
            }}
          />
        )}
      </Sheet>
    </>
  );
}

/** Whether a paper counts, how long still, and where its newer one stands. */
function StateNow({ paper: { isValid, daysLeft, endsSoon, newer } }: { paper: CaptainPaper }) {
  if (newer?.state === 'sent' || newer?.state === 'sentBack') {
    const hasCome = newer.state === 'sent';
    return (
      <span className="pills">
        {!isValid && (
          <Pill kind="bad">
            <Text id="over" />
          </Pill>
        )}
        <Pill kind={hasCome ? 'info' : 'warn'}>
          <Text id={hasCome ? 'newerCameShort' : 'askedForAnother'} />
        </Pill>
      </span>
    );
  }
  if (isValid && daysLeft !== null && endsSoon) {
    return (
      <Pill kind="warn">
        {daysLeft === 0 ? (
          <Text id="endsToday" />
        ) : (
          <Text id="endsAfter" values={{ time: counted('day', daysLeft) }} />
        )}
      </Pill>
    );
  }
  return (
    <Pill kind={isValid ? 'good' : 'bad'}>
      <Text id={isValid ? 'valid' : 'over'} />
    </Pill>
  );
}
