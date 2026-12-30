// Suspensions and appeals, papers that end, and changes: the three lists beside the applications (F047).
import type {
  ChangeList,
  ExpiringList,
  ExpiringPaper,
  OtherCarToReview,
  PortraitToReview,
  StaffPerson,
  Suspension,
  SuspensionList,
} from '@nawaina/api-client';
import { Icon, Notice, useOnline } from '@nawaina/web';
import type { ReactNode } from 'react';
import { goTo } from './address.ts';
import { mayDecide, PaperState, paperName, shortMoment, since, timeToAnswer } from './captains.tsx';
import { newerPaper, paperOfCar, useDeciding } from './deciding.tsx';
import {
  Avatar,
  type Kind,
  LoadingCards,
  LoadingTable,
  NotOpened,
  NotRefreshed,
  OfflineBar,
  Pill,
  RowLink,
  TableOf,
} from './parts.tsx';
import { counted } from './rides.tsx';
import { Text, textOf } from './texts.ts';
import type { LastAnswer } from './use-last-answer.ts';

type Props<Data> = {
  answer: LastAnswer<Data>;
  tabs: ReactNode;
  person: StaffPerson;
  onEnded: () => void;
  /** Reads again also what the tabs count. */
  again: () => Promise<unknown>;
};
type Deciding = ReturnType<typeof useDeciding>;

/** What all three lists have around them. */
function List<Data>({
  answer: { data, at, failure },
  tabs,
  again,
  deciding,
  what,
  coming,
  children,
}: Pick<Props<Data>, 'answer' | 'tabs' | 'again'> & {
  deciding: Deciding;
  what?: ReactNode;
  coming: ReactNode;
  children: (data: Data) => ReactNode;
}) {
  const online = useOnline();
  return (
    <>
      <OfflineBar at={at} />
      <div className="filters captain-tabs">{tabs}</div>
      {what && <Notice kind="information">{what}</Notice>}
      {deciding.meanwhile}
      {data ? (
        <>
          <NotRefreshed failure={failure} onRetry={again} />
          {children(data)}
        </>
      ) : failure ? (
        <NotOpened failure={failure} onRetry={again} />
      ) : (
        online && coming
      )}
      {deciding.sheet}
    </>
  );
}

const Head = ({ name, below, children }: { name: string; below: ReactNode; children?: ReactNode }) => (
  <div className="card-head">
    <Avatar name={name} />
    <div>
      <h2>{name}</h2>
      <p className="quiet">{below}</p>
    </div>
    {children}
  </div>
);

const HOUR = 3_600_000;

/** How long an appeal may still wait. By the clock of the server, because that of this device may be wrong. */
function AppealState({ suspension: { appeal }, now }: { suspension: Suspension; now: string }) {
  if (!appeal) {
    return (
      <Pill kind="quiet">
        <Text id="didNotAppeal" />
      </Pill>
    );
  }
  if (appeal.answeredAt) {
    return (
      <Pill kind="quiet">
        <Text id="wasAnswered" />
      </Pill>
    );
  }
  const hours = (new Date(appeal.answerBy).getTime() - new Date(now).getTime()) / HOUR;
  return (
    <Pill kind={appeal.isLate ? 'bad' : 'warn'}>
      {counted(appeal.isLate ? 'appealLate' : 'appealLeft', Math.max(1, Math.ceil(Math.abs(hours))))}
    </Pill>
  );
}

export function Suspended({ person, onEnded, again, ...list }: Props<SuspensionList>) {
  const deciding = useDeciding({ person, onEnded, again });
  return (
    <List {...{ ...list, again, deciding }} what={<Text id="suspendedWhat" />} coming={<LoadingCards />}>
      {({ suspensions, now }) =>
        suspensions.length === 0 ? (
          <TableOf
            label={textOf('suspendedAndAppeals')}
            columns={[]}
            rows={[]}
            icon="captain"
            nothing={<Text id="nobodySuspended" />}
            nothingWhat={<Text id="nobodySuspendedWhat" />}
            isLoading={list.answer.isLoading}
          />
        ) : (
          <ul className="cards">
            {suspensions.map((one) => (
              <OneSuspended key={one.id} {...{ suspension: one, now, person, show: deciding.show }} />
            ))}
          </ul>
        )
      }
    </List>
  );
}

type OneProps = { suspension: Suspension; now: string; person: StaffPerson; show: Deciding['show'] };
function OneSuspended({ suspension, now, person, show }: OneProps) {
  const { captain, reason, by, at, appeal, isWithOwner } = suspension;
  const may = mayDecide(suspension, person);
  const when = shortMoment(at);
  return (
    <li className="card roomy">
      <Head
        name={captain.name}
        below={
          by ? (
            <Text id="suspendedBy" values={{ name: by, when, reason }} />
          ) : (
            <Text id="suspendedAt" values={{ when, reason }} />
          )
        }
      >
        <AppealState suspension={suspension} now={now} />
      </Head>
      {appeal && (
        <div className="said">
          <small>
            <Text id="heWrote" values={{ name: captain.name, when: shortMoment(appeal.at) }} />
          </small>
          <p className="as-written">{appeal.words}</p>
          {appeal.hasPicture && (
            <button
              type="button"
              className="small-button plain with-icon"
              onClick={() => show({ at: 'picture', suspension })}
            >
              <Icon name="show" />
              <Text id="openAppealPicture" />
            </button>
          )}
        </div>
      )}
      {appeal?.answer && (
        <div className="said" data-ours>
          <small>
            {appeal.answeredBy ? (
              <Text id="ourAnswerBy" values={{ name: appeal.answeredBy }} />
            ) : (
              <Text id="ourAnswer" />
            )}
          </small>
          <p className="as-written">{appeal.answer}</p>
        </div>
      )}
      {isWithOwner && appeal && !may && (
        <p className="quiet">
          <Text id="nowWithOwner" values={{ time: timeToAnswer(appeal) }} />
        </p>
      )}
      <div className="actions">
        {may && (
          <button type="button" className="small-button" onClick={() => show({ at: 'restore', suspension })}>
            <Text id="restoreHim" />
          </button>
        )}
        {may && appeal && !appeal.answeredAt && (
          <button
            type="button"
            className="small-button plain"
            onClick={() => show({ at: 'keep', suspension })}
          >
            <Text id="keepSuspended" />
          </button>
        )}
        <button type="button" className="quiet-link" onClick={() => goTo(`/captains/${captain.id}`)}>
          <Text id="openFile" />
        </button>
      </div>
    </li>
  );
}

/** When a paper ends, or since when it has, and what the captain did about it. */
function ending({ daysLeft, newer, isSuspended }: ExpiringPaper): { kind: Kind; words: ReactNode } {
  const days = daysLeft ?? 0;
  const isOver = days < 0;
  // That it has ended stays to be seen, whatever is on its way (AC-2).
  if (!isOver && newer?.state === 'sent') return { kind: 'info', words: <Text id="newerCame" /> };
  if (!isOver && newer?.state === 'sentBack') return { kind: 'warn', words: <Text id="waitsForAnother" /> };
  if (days === 0) return { kind: 'warn', words: <Text id="endsToday" /> };
  if (days > 0) {
    return { kind: 'warn', words: <Text id="endsAfter" values={{ time: counted('day', days) }} /> };
  }
  if (days === -1) {
    return {
      ...{ kind: 'bad', words: <Text id={isSuspended ? 'endedYesterdayStopped' : 'endedYesterdayWorks'} /> },
    };
  }
  const time = counted('day', -days);
  return { kind: 'bad', words: <Text id={isSuspended ? 'endedStopped' : 'endedWorks'} values={{ time }} /> };
}

export function Ending({ person, onEnded, again, ...list }: Props<ExpiringList>) {
  const { data } = list.answer;
  const deciding = useDeciding({ person, onEnded, again, today: data?.today });
  const [first = 0, second = 0, third = 0] = data?.warnsBefore ?? [];
  const before = (days: number) => counted('day', days);
  const warns = data && { first: before(first), second: before(second), third: before(third) };
  const { show } = deciding;
  return (
    <List
      {...{ ...list, again, deciding }}
      what={warns && <Text id="endingWhat" values={warns} />}
      coming={<LoadingTable />}
    >
      {({ papers }) => (
        <TableOf
          look="people-table ending-table"
          label={textOf('endingPapers', { count: papers.length })}
          columns={[...(['captain', 'paper', 'ends', 'remindedHim'] as const).map((id) => textOf(id)), '']}
          rows={papers.map((paper) => {
            const { captain, kind, newer, daysLeft, isSuspended, reminders } = paper;
            const { kind: colour, words } = ending(paper);
            return {
              id: `${captain.id}-${kind}`,
              cells: [
                <RowLink key="name" to={`/captains/${captain.id}`}>
                  <span className="person">
                    <Avatar name={captain.name} />
                    <b>{captain.name}</b>
                  </span>
                </RowLink>,
                paperName(kind),
                <span key="ends" className="pills">
                  <Pill kind={colour}>{words}</Pill>
                  {(daysLeft ?? 0) < 0 && newer?.state === 'sent' && (
                    <Pill kind="info">
                      <Text id="newerCame" />
                    </Pill>
                  )}
                  {(daysLeft ?? 0) < 0 && newer?.state === 'sentBack' && (
                    <Pill kind="warn">
                      <Text id="waitsForAnother" />
                    </Pill>
                  )}
                </span>,
                newer?.state === 'sent' ? (
                  <Text key="reminded" id="noNeed" />
                ) : reminders === 0 ? (
                  <Text key="reminded" id="reminded_none" />
                ) : (
                  counted('reminded', reminders)
                ),
                newer?.state === 'sent' ? (
                  <button
                    key="act"
                    type="button"
                    className="small-button"
                    onClick={() => show(newerPaper(captain, kind, newer))}
                  >
                    <Text id="reviewIt" />
                  </button>
                ) : (daysLeft ?? 0) < 0 && !isSuspended ? (
                  <button
                    key="act"
                    type="button"
                    className="small-button danger"
                    onClick={() => show({ at: 'suspend', captain, ended: [kind], isAboutPaper: true })}
                  >
                    <Text id="suspendHim" />
                  </button>
                ) : null,
              ],
            };
          })}
          icon="document"
          nothing={<Text id="nothingEnds" />}
          nothingWhat={<Text id="nothingEndsWhat" values={{ first: warns?.first ?? '' }} />}
          isLoading={list.answer.isLoading}
        />
      )}
    </List>
  );
}

export function Changes({ person, onEnded, again, ...list }: Props<ChangeList>) {
  const deciding = useDeciding({ person, onEnded, again, today: list.answer.data?.today });
  return (
    <List {...{ ...list, again, deciding }} coming={<LoadingCards />}>
      {({ cars, portraits }) =>
        cars.length + portraits.length === 0 ? (
          <TableOf
            label={textOf('changeRequests', { count: 0 })}
            columns={[]}
            rows={[]}
            icon="captain"
            nothing={<Text id="noChanges" />}
            nothingWhat={<Text id="noChangesWhat" />}
            isLoading={list.answer.isLoading}
          />
        ) : (
          <ul className="cards two-cards">
            {cars.map((change) => (
              <NewCar key={change.id} change={change} deciding={deciding} />
            ))}
            {portraits.map((portrait) => (
              <NewPortrait key={portrait.newer.id} portrait={portrait} deciding={deciding} />
            ))}
          </ul>
        )
      }
    </List>
  );
}

function NewCar({ change, deciding }: { change: OtherCarToReview; deciding: Deciding }) {
  const { captain, car, present, papers, sameCar, sentAt } = change;
  const { show, say } = deciding;
  const isReady = papers.every(({ state, isValid }) => state === 'accepted' && isValid);
  return (
    <li className="card roomy">
      <Head
        name={captain.name}
        below={
          <>
            <Text id="newCarOf" />، <bdi>{shortMoment(sentAt)}</bdi>
          </>
        }
      />
      <p>
        <Text
          id="newCarWhat"
          values={{
            ...{ model: car.model, plate: car.plate, present: present.model },
            whose: car.isOwn ? '' : textOf('notHisCar'),
          }}
        />
      </p>
      {sameCar.map((other) => (
        <Notice key={other.id} kind="warning">
          <Text id="sameNewCar" values={{ name: other.name, since: since(other.since) }} />
        </Notice>
      ))}
      <ul className="paper-lines">
        {papers.map((paper) => (
          <li key={paper.kind}>
            <b>{paperName(paper.kind)}</b>
            {paper.state !== 'sent' && <PaperState paper={paper} />}
            {(paper.state === 'sent' || paper.state === 'accepted') && paper.id && (
              <button
                type="button"
                className="small-button plain"
                aria-label={textOf('openPaperOf', { paper: paperName(paper.kind) })}
                onClick={() => show(paperOfCar(change, paper))}
              >
                <Text id="openPaper" />
              </button>
            )}
          </li>
        ))}
      </ul>
      <div className="actions">
        <button
          type="button"
          className={`small-button ${isReady ? '' : 'plain'}`.trim()}
          onClick={() =>
            isReady ? show({ at: 'acceptCar', car: change }) : say(<Text id="acceptPapersFirst" />, false)
          }
        >
          <Text id="checkedAccept" />
        </button>
        <button
          type="button"
          className="small-button plain"
          onClick={() => show({ at: 'rejectCar', car: change })}
        >
          <Text id="refuse" />
        </button>
      </div>
    </li>
  );
}

/** The pictures themselves never stand here, because opening one is logged (INV-10). */
const NewPortrait = ({ portrait, deciding }: { portrait: PortraitToReview; deciding: Deciding }) => (
  <li className="card roomy">
    <Head
      name={portrait.captain.name}
      below={
        <>
          <Text id="newPortrait" />، <bdi>{shortMoment(portrait.sentAt)}</bdi>
        </>
      }
    />
    <p>
      <Text id="newPortraitWhat" />
    </p>
    <div className="actions">
      <button
        type="button"
        className="small-button with-icon"
        onClick={() => deciding.show({ at: 'portraits', portrait })}
      >
        <Icon name="show" />
        <Text id="openBoth" />
      </button>
    </div>
  </li>
);
