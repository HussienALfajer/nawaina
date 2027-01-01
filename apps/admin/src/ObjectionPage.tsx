import {
  askCaptainAboutPenalty,
  decidePenalty,
  type ObjectionPage as Objection,
  readObjection,
  readObjectionChat,
} from '@nawaina/api-client';
import { amount, Button, Icon, Notice, Sheet, useOnline } from '@nawaina/web';
import { CityMap, type Point } from '@nawaina/web/map';
import { type ReactNode, useCallback, useEffect, useMemo, useState } from 'react';
import { Between } from './Between.tsx';
import { NoSuchCase } from './ComplaintPage.tsx';
import { Due } from './ComplaintsPage.tsx';
import { useComplaints } from './complaints.ts';
import { Pair, when } from './money.tsx';
import { useNames } from './names.ts';
import type { OnePageProps } from './pages.ts';
import { LoadingCards, NotOpened, NotRefreshed, OfflineBar, Pill, useToast } from './parts.tsx';
import { Question } from './Question.tsx';
import { type Failure, failureText } from './request.tsx';
import { AGAIN_AFTER, counted, placeName } from './rides.tsx';
import { Text, type TextId, textOf } from './texts.ts';
import { useLastAnswer } from './use-last-answer.ts';
import { useSend } from './use-send.ts';

const MINUTE = 60_000;
/** Somebody else decided meanwhile, or asked the captain. */
const whyNot = ({ problem, ...rest }: Failure): ReactNode =>
  problem?.code === 'penalty_closed' || problem?.code === 'transition_refused' ? (
    <Text id="complaintClosedNow" />
  ) : (
    failureText({ problem, ...rest })
  );

/** An objection to a penalty: where the car was, what both say, and the decision that both read (AC-12, RIDE-42). */
export function ObjectionPage({ id, onTitle, onEnded }: OnePageProps) {
  const read = useCallback(
    (signal: AbortSignal, byItself: boolean) =>
      readObjection({ path: { id }, query: byItself ? { byItself: 'true' } : {}, signal }),
    [id],
  );
  const { data, at, failure, again } = useLastAnswer<Objection>(read, onEnded, AGAIN_AFTER);
  const online = useOnline();
  const number = data?.number;
  useEffect(() => {
    if (number) onTitle(textOf('objectionNumbered', { number }));
  }, [number, onTitle]);
  return (
    <>
      <OfflineBar at={at} />
      {data ? (
        <>
          <NotRefreshed failure={failure} onRetry={again} />
          <One objection={data} {...{ again, onEnded }} />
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

type OneProps = { objection: Objection; again: () => Promise<void>; onEnded: () => void };
type Shared = OneProps & { say: (words: ReactNode) => void };

function One({ objection, again, onEnded }: OneProps) {
  const { id, why, state, isLate, customer, captain } = objection;
  const { say, toast } = useToast();
  const list = useComplaints();
  const changed = useCallback(async () => {
    void list.again();
    await again();
  }, [list.again, again]);
  const shared = { objection, onEnded, say, again: changed };
  return (
    <>
      <div className="ride-head">
        {state === 'objected' ? (
          <Due {...objection} />
        ) : (
          <Pill kind="good">
            <Text id="complaintClosed" />
          </Pill>
        )}
        <b>
          <Text id={`says_${why}`} />
        </b>
        <span className="quiet">
          <Text id="fromCustomer" values={{ name: customer.name }} />
        </span>
      </div>
      {isLate && (
        <Notice kind="error">
          <Text id="ourWordIsBroken" values={{ name: customer.firstName }} />
        </Notice>
      )}
      <div className="ride-parts case-parts">
        <div className="ride-side">
          <WhereTheCarWas objection={objection} />
          <Between
            names={{ customer: customer.firstName, captain: captain.firstName }}
            read={(options) => readObjectionChat({ path: { id }, ...options })}
            onEnded={onEnded}
          />
        </div>
        <div className="ride-side">
          <WhatTheySay {...shared} />
          <Decision {...shared} />
        </div>
      </div>
      {toast}
    </>
  );
}

/** 5:12, as a clock that somebody waited by. */
const clock = (seconds: number) => `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;

/** What we know, and not what somebody says. It decides most objections. */
function WhereTheCarWas({ objection }: { objection: Objection }) {
  const { why, ride, facts, customerBefore, captainNoShows, captainRides, now } = objection;
  const { metres, metresBefore, car, waitedSeconds, freeMinutes, freeCancelMinutes } = facts;
  const { lateMinutes, nearMetres, nearerMetres, isPlaceFaked } = facts;
  const names = useNames();
  // The page is read every few seconds, and the view must stay where somebody moved it.
  const way = JSON.stringify(car ? [ride.from, car] : [ride.from]);
  // biome-ignore lint/correctness/useExhaustiveDependencies: the same way is the same view
  const view = useMemo((): Point[] => (car ? [ride.from, car] : [ride.from]), [way]);
  const today = new Date(now);
  const since = Date.parse(ride.endedAt) - Date.parse(ride.acceptedAt);
  const isNoShow = why === 'no_show';
  const nearer = metres === null || metresBefore === null ? null : metresBefore - metres;
  const reached = Date.parse(ride.arrivedAt ?? ride.endedAt) - Date.parse(ride.promisedAt);
  return (
    <section className="ride-section" aria-labelledby="where-the-car-was">
      <h2 id="where-the-car-was">
        <Text id="whereWasTheCar" />
      </h2>
      <div className="card roomy">
        <div className="ride-map case-map">
          <CityMap view={view} names={names} chosen={ride.from} car={car ?? undefined} />
        </div>
        <b>
          {metres === null ? (
            <Text id="carUnknown" />
          ) : isNoShow || metresBefore === null || nearer === null ? (
            <Text id="carAway" values={{ metres }} />
          ) : nearer > 0 ? (
            <Text id="cameNearer" values={{ metres: nearer, before: metresBefore }} />
          ) : (
            <Text id="cameNoNearer" values={{ metres }} />
          )}
        </b>
        <small className="quiet">
          <Text
            id={isNoShow ? 'hasToBeNear' : 'hasToComeNearer'}
            values={{ metres: isNoShow ? nearMetres : nearerMetres }}
          />
        </small>
        {isPlaceFaked && (
          <Notice kind="warning">
            <Text id="placeWasFaked" />
          </Notice>
        )}
        <Pair name={<Text id="promisedTime" values={{ late: counted('minute', lateMinutes) }} />}>
          <Text
            id={reached < MINUTE ? 'promiseKept' : 'promiseBroken'}
            values={{ time: when(ride.promisedAt, today), late: clock(Math.round(reached / 1_000)) }}
          />
        </Pair>
        {isNoShow ? (
          <>
            <Pair name={<Text id="carArrived" />}>
              {ride.arrivedAt ? when(ride.arrivedAt, today) : <Text id="arrivalNotHeard" />}
            </Pair>
            {waitedSeconds !== null && (
              <Pair name={<Text id="waitedOf" values={{ time: clock(freeMinutes * 60) }} />}>
                <bdi dir="ltr">{clock(waitedSeconds)}</bdi>
              </Pair>
            )}
            <Pair name={<Text id="captainCalledHim" />}>
              {facts.calls === 0 ? (
                <Text id="notInTheApp" />
              ) : (
                <Text
                  id={facts.answeredCalls > 0 ? 'callsAnswered' : 'callsNotAnswered'}
                  values={{ times: counted('time', facts.calls) }}
                />
              )}
            </Pair>
          </>
        ) : (
          <>
            <Pair name={<Text id="ev_accepted" values={{ captain: objection.captain.firstName }} />}>
              {when(ride.acceptedAt, today)}
            </Pair>
            <Pair
              name={
                freeCancelMinutes > 0 ? (
                  <Text id="cancelledFree" values={{ time: counted('minute', freeCancelMinutes) }} />
                ) : (
                  <Text id="theCancelling" />
                )
              }
            >
              <Text id="afterSoLong" values={{ time: clock(Math.round(since / 1_000)) }} />
            </Pair>
          </>
        )}
        <Pair name={<Text id="objectionsBefore" />}>
          {customerBefore === 0 ? <Text id="noneBefore" /> : customerBefore}
        </Pair>
        <Pair name={<Text id="noShowsBefore" />}>
          <Text id="noShowsOf" values={{ count: captainNoShows, rides: captainRides }} />
        </Pair>
      </div>
    </section>
  );
}

function WhatTheySay({ objection, again, onEnded, say }: Shared) {
  const { id, state, words, madeAt, now, asked, customer, captain } = objection;
  const { send, isBusy, failure } = useSend(onEnded);
  const online = useOnline();
  const today = new Date(now);
  const isOpen = state === 'objected';
  const askThem = async () => {
    const answer = await send(
      ['ask', id],
      (options) => askCaptainAboutPenalty({ path: { id }, ...options }),
      again,
    );
    if (answer !== undefined) say(<Text id="questionArrived" />);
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
          <p className="bubble quoted" data-by="team">
            <b>
              <Text id="customerAt" values={{ name: customer.firstName }} /> {when(madeAt, today)}
            </b>
            <span dir="auto">{words}</span>
          </p>
          {asked?.answer && (
            <p className="bubble quoted" data-by="person">
              <b>
                <Text id="captainAt" values={{ name: captain.firstName }} />{' '}
                {when(asked.answeredAt ?? asked.at, today)}
              </b>
              <span dir="auto">{asked.answer}</span>
            </p>
          )}
        </div>
        {!asked && isOpen && (
          <>
            <p className="quiet">
              <Text id="captainNotAsked" />
            </p>
            {failure && <Notice kind="error">{whyNot(failure)}</Notice>}
            <button
              type="button"
              className="small-button plain"
              disabled={!online || isBusy}
              aria-busy={isBusy}
              onClick={askThem}
            >
              <Text id="askTheCaptain" />
            </button>
          </>
        )}
        {asked && !asked.answer && (
          <p className="quiet with-sign">
            <Icon name="time" />
            <span>
              <Text
                id={asked.isOver ? 'didNotAnswer' : isOpen ? 'hasTimeUntil' : 'decidedBeforeAnswer'}
                values={{ at: when(asked.at, today), until: when(asked.until, today) }}
              />{' '}
              {isOpen && !asked.isOver && <Text id="decideWithoutHim" />}
            </span>
          </p>
        )}
      </div>
    </section>
  );
}

type Way = 'waive' | 'keep';
const WAYS: Record<Way, { title: TextId; what: TextId; go: TextId; done: TextId }> = {
  waive: {
    ...{ title: 'cancelPenaltyTitle', what: 'cancelPenaltyWhat' },
    ...{ go: 'cancelPenalty', done: 'penaltyCancelledNow' },
  },
  keep: {
    ...{ title: 'keepPenaltyTitle', what: 'keepPenaltyWhat' },
    ...{ go: 'keepPenalty', done: 'penaltyKeptNow' },
  },
};

/** Neither way is the main one: the page must not lean to a side. */
function Decision({ objection, again, onEnded, say }: Shared) {
  const { id, why, state, amount: of, ride, captain, decision, reason, closedBy } = objection;
  const [open, setOpen] = useState<Way>();
  const { send, isBusy, failure, forgetFailure } = useSend(onEnded);
  const online = useOnline();
  const show = (next: Way | undefined) => {
    forgetFailure();
    setOpen(next);
  };
  const save = async (words: string) => {
    if (!open) return;
    const body = { decision: open, reason: words };
    const answer = await send(
      ['decide', id, body],
      (options) => decidePenalty({ path: { id }, body, ...options }),
      again,
    );
    if (answer === undefined) return again();
    say(<Text id={WAYS[open].done} />);
    show(undefined);
  };
  const reasons: Record<Way, TextId[]> = {
    waive: ['waive_wrongPoint', 'waive_noProof'],
    keep: [why === 'no_show' ? 'keep_carWasThere' : 'keep_onTheWay'],
  };
  return (
    <section className="ride-section" aria-labelledby="the-decision">
      <h2 id="the-decision">
        <Text id="theDecision" />
      </h2>
      <div className="card roomy decision">
        <div className="pair total first">
          <span>
            <Text id="penaltyTo" values={{ name: captain.firstName }} />
          </span>
          <b>{amount(of)}</b>
        </div>
        <small className="quiet">
          <Text
            id="penaltyOfRide"
            values={{
              ...{ number: ride.number, price: amount(ride.price) },
              ...{ from: placeName(ride.from), to: placeName(ride.to) },
            }}
          />
        </small>
        {decision ? (
          <>
            <Pill kind="good">
              <Text id={decision === 'waive' ? 'penaltyIsCancelled' : 'penaltyIsKept'} />
            </Pill>
            <small className="quiet">
              <Text id="writtenBy" values={{ name: closedBy ?? '' }} />
            </small>
            <p className="as-written">{reason}</p>
          </>
        ) : state !== 'objected' ? (
          <Pill kind="quiet">
            <Text id="penaltyLapsed" />
          </Pill>
        ) : (
          <>
            <p className="quiet">
              <Text id="notAskedYet" />
            </p>
            {(['waive', 'keep'] as const).map((way) => (
              <Button key={way} kind="secondary" offline={!online} onPress={() => show(way)}>
                <Text id={WAYS[way].go} />
              </Button>
            ))}
          </>
        )}
      </div>
      <Sheet
        isOpen={open !== undefined}
        title={open && <Text id={WAYS[open].title} />}
        onClose={() => show(undefined)}
      >
        {open && (
          <Question
            key={open}
            text={<Text id={WAYS[open].what} values={{ amount: amount(of) }} />}
            reasons={reasons[open]}
            go={WAYS[open].go}
            own="reasonForBoth"
            isBusy={isBusy}
            failure={failure}
            explain={whyNot}
            onGo={save}
          />
        )}
      </Sheet>
    </section>
  );
}
