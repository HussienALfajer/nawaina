import {
  type Balance,
  type BalanceLine,
  type CaptainFile,
  type CaptainHistory,
  type CaptainPaper,
  readCaptain,
  readCaptainBalance,
  readCaptainHistory,
  type StaffPerson,
  showCaptainNumber,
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
import { newerPaper, useDeciding } from './deciding.tsx';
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
import { counted } from './rides.tsx';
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
const seesMoney = ({ permissions }: StaffPerson) => permissions.includes('readMoney');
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
            <HisBalance id={captain.id} onEnded={onEnded} />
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
  const action = !data ? null : !suspension ? (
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
            <HisBalance id={id} onEnded={onEnded} />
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
function Head({ captain, action, showing, onEnded }: HeadProps) {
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
        <CaptainState state={captain.state} />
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

/** What he has with us, and every line that made it so. */
function HisBalance({ id, onEnded }: { id: string; onEnded: () => void }) {
  const send = useCallback((signal: AbortSignal) => readCaptainBalance({ path: { id }, signal }), [id]);
  const { data, failure, again } = useLastAnswer<Balance>(send, onEnded);
  const online = useOnline();
  if (!data) {
    return failure ? <NotOpened failure={failure} onRetry={again} /> : online ? <LoadingCards /> : null;
  }
  return (
    <>
      <NotRefreshed failure={failure} onRetry={again} />
      <div className="account">
        <div className="account-side">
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
        </div>
        <StatementOf<BalanceLine>
          first={data}
          readOlder={(before, signal) => readCaptainBalance({ path: { id }, query: { before }, signal })}
          onEnded={onEnded}
          titleOf={({ kind, shop, ride }) =>
            ride?.to ? (
              ride.to
            ) : kind === 'topUp' ? (
              <Text id="topUpFrom" values={{ shop }} />
            ) : (
              <Text id={kind === 'commission' ? 'commissionOfRide' : 'correction'} />
            )
          }
          below={({ ride }) =>
            ride && (
              <Text
                id="commissionFrom"
                values={{ rate: <Percent of={ride.rate} />, price: digits(ride.price) }}
              />
            )
          }
          movedBy={({ amount: of }) => of}
          details={({ kind, amount: of, shop, ride }) =>
            ride ? (
              <Calculation ride={ride} />
            ) : (
              <>
                <Pair name={<Text id={kind === 'topUp' ? 'paidCash' : 'theAmount'} />}>
                  {kind === 'topUp' ? amount(of) : <Amount of={of} />}
                </Pair>
                {shop && <Pair name={<Text id="whoTookIt" />}>{shop}</Pair>}
              </>
            )
          }
          after="balanceAfter"
          nothing={<Text id="noLines" />}
          nothingWhat={<Text id="noLinesWhat" />}
        >
          <Text id="linesStay" />
        </StatementOf>
      </div>
    </>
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
