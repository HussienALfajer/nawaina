import {
  type ApplicationList,
  type ApplicationRow,
  type CaptainList,
  type CaptainRow,
  type ChangeList,
  type ExpiringList,
  readApplications,
  readCaptains,
  readChanges,
  readExpiring,
  readSuspensions,
  type SuspensionList,
} from '@nawaina/api-client';
import { Button, Field, Icon, Notice, Sheet, useOnline } from '@nawaina/web';
import { useCallback, useEffect, useState } from 'react';
import { goTo, useAddress } from './address.ts';
import { CaptainState, longMoment, shortMoment, since, timeToAnswer } from './captains.tsx';
import { useKept } from './kept.ts';
import { OfficeForm } from './OfficeForm.tsx';
import type { PageProps, PersonalPageProps } from './pages.ts';
import {
  Avatar,
  Chips,
  type Kind,
  LoadingTable,
  NotOpened,
  NotRefreshed,
  OfflineBar,
  Pill,
  RowLink,
  TableOf,
  useToast,
} from './parts.tsx';
import { ask, type Failure, hasFailed } from './request.tsx';
import { counted } from './rides.tsx';
import { Text, textOf } from './texts.ts';
import { useBusy } from './use-intention.ts';
import { useLastAnswer } from './use-last-answer.ts';
import { Changes, Ending, Suspended } from './Watching.tsx';

/** Until somebody has stopped typing, in milliseconds. */
const TYPING = 300;

/** Who wants to drive for us, and who does (F037, F082). */
export function CaptainsPage({ person, onEnded }: PersonalPageProps) {
  const isReviewer = person.permissions.includes('reviewCaptains');
  return isReviewer ? <Every person={person} onEnded={onEnded} /> : <All onEnded={onEnded} />;
}

type Props = Pick<PageProps, 'onEnded'>;

const SHOWN = ['new', 'all', 'suspended', 'ending', 'changes'] as const;
type Shown = (typeof SHOWN)[number];
const showIt = (value: Shown, { instead = true } = {}) =>
  goTo(value === 'new' ? '/captains' : `/captains?show=${value}`, { instead });

const toSuspensions = (signal: AbortSignal) => readSuspensions({ signal });
const toExpiring = (signal: AbortSignal) => readExpiring({ signal });
const toChanges = (signal: AbortSignal) => readChanges({ signal });
const toApplications = (signal: AbortSignal) => readApplications({ signal });

/** All that waits for whoever reviews captains. The tabs say how much of it there is. */
function Every({ person, onEnded }: PersonalPageProps) {
  const address = useAddress();
  const show = SHOWN.find((one) => one === address.searchParams.get('show')) ?? 'new';
  const joining = useLastAnswer<ApplicationList>(toApplications, onEnded);
  const suspended = useLastAnswer<SuspensionList>(toSuspensions, onEnded);
  const ending = useLastAnswer<ExpiringList>(toExpiring, onEnded);
  const changes = useLastAnswer<ChangeList>(toChanges, onEnded);
  const readings = [suspended.again, ending.again, changes.again] as const;
  // One decision can change all three: a paper that is accepted, or a car.
  // biome-ignore lint/correctness/useExhaustiveDependencies: the array is new each time, what is in it is not
  const again = useCallback(() => Promise.all(readings.map((read) => read())), readings);
  const [total, setTotal] = useState<number>();
  // Of the captains only their number stands here, until somebody opens that list.
  useEffect(() => {
    if (show === 'all') return;
    ask<CaptainList>((signal) => readCaptains({ signal })).then((all) => {
      if (!hasFailed(all)) setTotal(all.total);
    });
  }, [show]);
  const waiting = suspended.data?.suspensions.filter(({ appeal }) => appeal && !appeal.answeredAt) ?? [];
  const late = waiting.flatMap(({ id, captain, appeal }) =>
    appeal?.isLate ? [{ id, captain, appeal }] : [],
  );
  const { cars, portraits } = changes.data ?? {};
  const words: Record<Shown, React.ReactNode> = {
    new: <Text id="joining" values={{ count: joining.data?.waiting ?? '' }} />,
    all: <Text id="allCaptains" values={{ count: total ?? '' }} />,
    suspended: (
      <>
        <Text id="suspendedAndAppeals" />
        {waiting.length > 0 && (
          <i className="dot" data-kind={late.length > 0 ? 'bad' : 'warn'}>
            <span className="only-heard">، {textOf(late.length > 0 ? 'isLateHere' : 'waitsForAnswer')}</span>
          </i>
        )}
      </>
    ),
    ending: <Text id="endingPapers" values={{ count: ending.data?.papers.length ?? '' }} />,
    changes: (
      <Text id="changeRequests" values={{ count: cars && portraits ? cars.length + portraits.length : '' }} />
    ),
  };
  const chips = (
    <Chips
      label={textOf('whichCaptains')}
      choices={SHOWN.map((value) => ({ value, words: words[value] }))}
      chosen={show}
      onChoose={(value) => showIt(value)}
    />
  );
  const forOwner =
    person.role === 'owner' && show !== 'suspended'
      ? late.map(({ id, captain, appeal }) => (
          <Notice
            key={id}
            kind="error"
            action={{
              text: <Text id="openAppeal" />,
              onPress: () => showIt('suspended', { instead: false }),
            }}
          >
            <Text id="lateForOwner" values={{ name: captain.name, time: timeToAnswer(appeal) }} />
          </Notice>
        ))
      : [];
  const tabs = (
    <>
      {forOwner.length > 0 && <div className="for-owner">{forOwner}</div>}
      {chips}
    </>
  );
  const shared = { tabs, person, onEnded, again };
  switch (show) {
    case 'all':
      return <All onEnded={onEnded} onTotal={setTotal} tabs={tabs} />;
    case 'suspended':
      return <Suspended {...shared} answer={suspended} />;
    case 'ending':
      return <Ending {...shared} answer={ending} />;
    case 'changes':
      return <Changes {...shared} answer={changes} />;
    default:
      return <Joining answer={joining} onEnded={onEnded} tabs={tabs} />;
  }
}

const STAGES: Record<ApplicationRow['stage'], Kind> = {
  sentBack: 'warn',
  expired: 'bad',
  papers: 'quiet',
  toReview: 'info',
  interview: 'warn',
  face: 'info',
  car: 'info',
  agreement: 'info',
  criminalRecord: 'info',
  ready: 'good',
  rejected: 'quiet',
  activated: 'good',
};
const Stage = ({ row: { stage, missing, interviewAt } }: { row: ApplicationRow }) => (
  <Pill kind={STAGES[stage]}>
    {stage === 'papers' ? (
      counted('papersLeft', missing)
    ) : stage === 'face' && interviewAt ? (
      longMoment(interviewAt)
    ) : (
      <Text id={`stage_${stage}`} />
    )}
  </Pill>
);

type JoiningProps = Props & {
  answer: ReturnType<typeof useLastAnswer<ApplicationList>>;
  tabs: React.ReactNode;
};
function Joining({ answer: { data, at, failure, again, isLoading }, tabs, onEnded }: JoiningProps) {
  const [isOpen, setOpen] = useState(false);
  const online = useOnline();
  const { say, toast } = useToast();
  // Whoever asked for it stands at the counter and waits for this word.
  const [wasErased, setErased] = useKept('erased', false);
  useEffect(() => {
    if (!wasErased) return;
    setErased(false);
    say(<Text id="erased" />);
  }, [wasErased, setErased, say]);
  return (
    <>
      <OfflineBar at={at} />
      <div className="filters captain-tabs">
        {tabs}
        <button type="button" className="small-button with-icon" onClick={() => setOpen(true)}>
          <Icon name="plus" />
          <Text id="officeApplication" />
        </button>
      </div>
      {data ? (
        <>
          <NotRefreshed failure={failure} onRetry={again} />
          <TableOf
            look="people-table joining-table"
            label={textOf('captainsPage')}
            columns={[textOf('applicant'), textOf('car'), textOf('arrived'), textOf('stage')]}
            rows={data.applications.map((row) => ({
              id: row.id,
              cells: [
                <RowLink key="name" to={`/captains/application/${row.id}`}>
                  <span className="person">
                    <Avatar name={row.name} />
                    <b>{row.name}</b>
                  </span>
                </RowLink>,
                row.model,
                <bdi key="arrived">{shortMoment(row.sentAt)}</bdi>,
                <Stage key="stage" row={row} />,
              ],
            }))}
            icon="captain"
            nothing={<Text id="noApplications" />}
            nothingWhat={<Text id="noApplicationsWhat" />}
            isLoading={isLoading}
          />
        </>
      ) : failure ? (
        <NotOpened failure={failure} onRetry={again} />
      ) : (
        online && <LoadingTable />
      )}
      <Sheet isOpen={isOpen} title={<Text id="officeApplication" />} onClose={() => setOpen(false)}>
        <OfficeForm onEnded={onEnded} onOpened={({ id }) => goTo(`/captains/application/${id}`)} />
      </Sheet>
      {toast}
    </>
  );
}

function All({
  onEnded,
  onTotal,
  tabs,
}: Props & { onTotal?: (total: number) => void; tabs?: React.ReactNode }) {
  const [typed, setTyped] = useState('');
  const [search, setSearch] = useState('');
  const online = useOnline();
  useEffect(() => {
    const timer = setTimeout(() => setSearch(typed.trim()), TYPING);
    return () => clearTimeout(timer);
  }, [typed]);
  const send = useCallback(
    (signal: AbortSignal) => readCaptains({ query: search ? { search } : {}, signal }),
    [search],
  );
  const { data, at, failure, again, isLoading, isOfAnother } = useLastAnswer<CaptainList>(send, onEnded);
  const total = data?.total;
  useEffect(() => {
    if (total !== undefined) onTotal?.(total);
  }, [total, onTotal]);
  return (
    <>
      <OfflineBar at={at} />
      {tabs && <div className="filters captain-tabs">{tabs}</div>}
      <div className="find-line">
        <Field
          label={<Text id="findCaptain" />}
          icon="search"
          value={typed}
          example={textOf('findCaptainExample')}
          onChange={(value) => setTyped(value.slice(0, 80))}
        />
      </div>
      {data && !(isOfAnother && failure) ? (
        <>
          <NotRefreshed failure={failure} onRetry={again} />
          <Captains
            // Begins anew with every answer, and with it the older ones.
            key={at?.getTime()}
            first={data}
            search={search}
            isLoading={isLoading || isOfAnother}
            onEnded={onEnded}
          />
        </>
      ) : failure ? (
        <NotOpened failure={failure} onRetry={again} />
      ) : (
        online && <LoadingTable />
      )}
    </>
  );
}

type CaptainsProps = Props & { first: CaptainList; search: string; isLoading: boolean };
function Captains({ first, search, isLoading, onEnded }: CaptainsProps) {
  const [older, setOlder] = useState<{ captains: CaptainRow[]; next: string | null }>();
  const [failure, setFailure] = useState<Failure>();
  const { isBusy, begin, end } = useBusy();
  const online = useOnline();
  const next = older ? older.next : first.next;
  const readOn = async () => {
    if (!next || !begin()) return;
    setFailure(undefined);
    const query = { before: next, ...(search && { search }) };
    const answer = await ask<CaptainList>((signal) => readCaptains({ query, signal }));
    end();
    if (!hasFailed(answer)) {
      setOlder((now) => ({
        captains: [...(now?.captains ?? []), ...answer.captains],
        next: answer.next,
      }));
    } else if (answer.problem?.code === 'signed_out') onEnded();
    else setFailure(answer);
  };
  return (
    <>
      <TableOf
        look="people-table captains-table"
        label={textOf('captainsPage')}
        columns={(['captain', 'car', 'itsState', 'hisRides', 'withUs'] as const).map((id) => textOf(id))}
        rows={[...first.captains, ...(older?.captains ?? [])].map((captain) => ({
          id: captain.id,
          cells: [
            <RowLink key="name" to={`/captains/${captain.id}`}>
              <span className="person">
                <Avatar name={captain.name} />
                <b>{captain.name}</b>
              </span>
            </RowLink>,
            <span key="car" className="two-lines">
              {captain.model}
              <small>
                <bdi>{captain.plate}</bdi>
              </small>
            </span>,
            <CaptainState key="state" state={captain.state} />,
            captain.rides,
            since(captain.since),
          ],
        }))}
        icon="captain"
        nothing={<Text id={search ? 'noCaptain' : 'noCaptains'} />}
        nothingWhat={<Text id={search ? 'noCaptainWhat' : 'noCaptainsWhat'} />}
        isLoading={isLoading}
      />
      {failure && <NotOpened failure={failure} onRetry={readOn} />}
      {next && !failure && (
        <Button kind="secondary" busy={isBusy} offline={!online} onPress={readOn}>
          <Text id="older" />
        </Button>
      )}
    </>
  );
}
