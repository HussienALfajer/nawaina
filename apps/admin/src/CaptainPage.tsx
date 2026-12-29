import {
  type CaptainFile,
  type CaptainHistory,
  type CaptainPaper,
  readCaptain,
  readCaptainHistory,
  showCaptainNumber,
} from '@nawaina/api-client';
import { Button, Icon, Nothing, Notice, Sheet, syrianDay, syrianTime, useOnline } from '@nawaina/web';
import { useCallback, useState } from 'react';
import privateCar from '../../../packages/mobile/cars/private.webp';
import taxi from '../../../packages/mobile/cars/taxi.webp';
import { goTo } from './address.ts';
import { CaptainState, paperName, printedDay, since, standsOn } from './captains.tsx';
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
import { isText, Text, textOf } from './texts.ts';
import { useLastAnswer } from './use-last-answer.ts';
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
            reader={person.name}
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

const TABS = ['overview', 'hisPapers', 'hisHistory'] as const;
type Props = { captain: CaptainFile; isReviewer: boolean; reader: string; onEnded: () => void };

function Captain({ captain, isReviewer, reader, onEnded }: Props) {
  const [chosen, setTab] = useState<(typeof TABS)[number]>('overview');
  // Whoever loses the permission loses the papers at once (AC-16).
  const tab = isReviewer ? chosen : 'overview';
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
      </div>
      {failure && <Notice kind="error">{failureText(failure)}</Notice>}
      {isReviewer && (
        <div className="file-tabs">
          <Chips
            label={textOf('captainFile')}
            choices={TABS.map((value) => ({ value, words: <Text id={value} /> }))}
            chosen={tab}
            onChoose={setTab}
          />
        </div>
      )}
      {tab === 'overview' ? (
        <Overview captain={captain} />
      ) : (
        <File id={id} captain={captain} tab={tab} reader={reader} say={say} onEnded={onEnded} />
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

type FileProps = {
  id: string;
  captain: CaptainFile;
  tab: 'hisPapers' | 'hisHistory';
  reader: string;
  say: (words: React.ReactNode, isDone?: boolean) => void;
  onEnded: () => void;
};
/** Papers and what happened, for whoever may open papers. */
function File({ id, captain, tab, reader, say, onEnded }: FileProps) {
  const send = useCallback((signal: AbortSignal) => readCaptainHistory({ path: { id }, signal }), [id]);
  const { data, failure, again } = useLastAnswer<CaptainHistory>(send, onEnded);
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
          rows={data.events.map(({ id: line, at, who, action, document }) => {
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
                    values={{ document: paper && isText(paper) ? textOf(paper) : document }}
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
              <Pill key="state" kind={paper.isValid ? 'good' : 'bad'}>
                <Text id={paper.isValid ? 'valid' : 'over'} />
              </Pill>,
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
