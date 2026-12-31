import {
  askAboutSignal,
  closeSignal,
  readSignal,
  type SignalPage as Signal,
  type SignalAccount,
  type SignalEvidence,
  type StaffPerson,
  suspendCaptain,
  suspendCustomer,
  warnFromSignal,
} from '@nawaina/api-client';
import { Button, Icon, Nothing, Notice, Sheet, useOnline } from '@nawaina/web';
import { type ReactNode, useCallback, useState } from 'react';
import { goTo } from './address.ts';
import { when } from './money.tsx';
import type { OnePageProps } from './pages.ts';
import { Avatar, LoadingCards, NotOpened, NotRefreshed, OfflineBar, RowLink, useToast } from './parts.tsx';
import { Question } from './Question.tsx';
import { type Failure, failureText } from './request.tsx';
import { AGAIN_AFTER } from './rides.tsx';
import { SignalState, sideOf } from './SignalsPage.tsx';
import { useSignals } from './signals.ts';
import { isText, Text, type TextId, textOf } from './texts.ts';
import { useLastAnswer } from './use-last-answer.ts';
import { useSend } from './use-send.ts';

/** As many letters as the server takes. */
const MOST_IN_WARNING = 500;

const whyNot = (failure: Failure): ReactNode => {
  const { code = '' } = failure.problem ?? {};
  if (code === 'signal_closed') return <Text id="signalClosedNow" />;
  return code === 'transition_refused' || code === 'suspended' ? (
    <Text id="suspendedBefore" />
  ) : (
    failureText(failure)
  );
};

/** Whom this person of the team may suspend. A captain stays with the owner and the reviewer of captains (AC-3). */
export const maySuspend = ({ permissions }: StaffPerson, side: SignalAccount['side']) =>
  permissions.includes(side === 'captain' ? 'reviewCaptains' : 'suspendCustomers');

/** One signal: what we saw, and what a person makes of it. It never decides anything by itself (CAP-22). */
export function SignalPage({ id, person, onEnded }: OnePageProps) {
  const read = useCallback(
    (signal: AbortSignal, byItself: boolean) =>
      readSignal({ path: { id }, query: byItself ? { byItself: 'true' } : {}, signal }),
    [id],
  );
  const { data, at, failure, again } = useLastAnswer<Signal>(read, onEnded, AGAIN_AFTER);
  const online = useOnline();
  return (
    <>
      <OfflineBar at={at} />
      {data ? (
        <>
          <NotRefreshed failure={failure} onRetry={again} />
          <One signal={data} {...{ person, again, onEnded }} />
        </>
      ) : failure?.problem?.code === 'not_found' ? (
        <div className="card">
          <Nothing picture={<Icon name="attention" />} title={<Text id="noSuchSignal" />} text="">
            <Button kind="secondary" onPress={() => goTo('/signals')}>
              <Text id="toSignals" />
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

type OneProps = { signal: Signal; person: StaffPerson; again: () => Promise<void>; onEnded: () => void };
function One({ signal, person, again, onEnded }: OneProps) {
  const { pattern, number } = signal;
  const { say, toast } = useToast();
  const list = useSignals();
  const changed = useCallback(async () => {
    void list.again();
    await again();
  }, [list.again, again]);
  const { side, name, id } = signal.person;
  const file = `/${side === 'captain' ? 'captains' : 'customers'}/${id}`;
  const maySeeFile = person.permissions.includes(side === 'captain' ? 'readCaptains' : 'suspendCustomers');
  const who = (
    <>
      <b>{name}</b> <Text id={sideOf(side)} />
    </>
  );
  return (
    <>
      <div className="ride-head person-head">
        <Avatar name={name} />
        <b>
          <Text id={`pattern_${pattern}`} />
        </b>
        <span className="quiet">
          <bdi>{number}</bdi>
        </span>
        <span className="signal-who">{maySeeFile ? <RowLink to={file}>{who}</RowLink> : who}</span>
        <SignalState state={signal.state} />
      </div>
      <div className="ride-parts case-parts">
        <WhatWeSaw signal={signal} mayReadRides={person.permissions.includes('readRides')} />
        <WhatWeDo {...{ signal, person, onEnded, say }} again={changed} />
      </div>
      {toast}
    </>
  );
}

const kmOf = (metres: number) => Math.round(metres / 100) / 10;
/** What one line of the evidence says, in words. */
function saw({ pattern, person }: Signal, line: SignalEvidence): ReactNode {
  switch (pattern) {
    case 'drives':
      return <Text id="saw_drives" values={{ km: kmOf(line.metres ?? 0) }} />;
    case 'pair':
      return <Text id="saw_pair" values={{ name: line.other ?? '' }} />;
    case 'place':
      return line.isFaked ? <Text id="saw_faked" /> : <Text id="saw_jump" values={{ kmh: line.kmh ?? 0 }} />;
    case 'cancels': {
      const why = `left_${line.why}`;
      if (person.side === 'customer') return <Text id="saw_cancelled" />;
      return isText(why) ? (
        <Text id="saw_gaveBackWhy" values={{ why: textOf(why) }} />
      ) : (
        <Text id="saw_gaveBack" />
      );
    }
    default:
      return <Text id="saw_average" values={{ count: line.counted ?? 0 }} />;
  }
}

function WhatWeSaw({ signal, mayReadRides }: { signal: Signal; mayReadRides: boolean }) {
  const { evidence, accounts, now, pattern } = signal;
  const today = new Date(now);
  return (
    <section className="ride-section" aria-labelledby="what-we-saw">
      <h2 id="what-we-saw">
        <Text id="whatWeSaw" />
      </h2>
      <ol className="card happened">
        {accounts.map(({ id, name, side, at }, place) => (
          <li key={id} data-on>
            <b>{name}</b>{' '}
            <small>
              <Text id={place === 0 ? 'cameFirst' : 'cameAt'} values={{ when: when(at, today) }} />،{' '}
              <Text id={sideOf(side)} />
            </small>
          </li>
        ))}
        {evidence.map((line, place) => (
          // biome-ignore lint/suspicious/noArrayIndexKey: two lines of the same moment may be alike
          <li key={place} data-on>
            <b>
              {pattern === 'average' ? (
                <Text id="averageIs" values={{ average: (line.average ?? 0).toFixed(1) }} />
              ) : (
                line.at && when(line.at, today)
              )}
              {line.ride && (
                <>
                  ،{' '}
                  {mayReadRides && line.rideId ? (
                    <button
                      type="button"
                      className="quiet-link"
                      onClick={() => goTo(`/rides/${line.rideId}`)}
                    >
                      <Text id="rideNumbered" values={{ number: line.ride }} />
                    </button>
                  ) : (
                    <Text id="rideNumbered" values={{ number: line.ride }} />
                  )}
                </>
              )}
            </b>{' '}
            <small>{saw(signal, line)}</small>
          </li>
        ))}
      </ol>
    </section>
  );
}

type Open =
  { at: 'close' } | { at: 'warn' } | { at: 'suspend'; whom: Pick<SignalAccount, 'id' | 'side' | 'name'> };
type DoProps = OneProps & { say: (words: ReactNode, isDone?: boolean) => void };
function WhatWeDo({ signal, person, again, onEnded, say }: DoProps) {
  const { id, pattern, state, reason, by, accounts, conversationId } = signal;
  const [open, setOpen] = useState<Open>();
  const { send, isBusy, failure, forgetFailure } = useSend(onEnded);
  const online = useOnline();
  const isDecided = state !== 'new' && state !== 'asked';
  const isCaptain = signal.person.side === 'captain';
  const mayAnswer = person.permissions.includes('answerPeople');
  const ask = async () => {
    const answer = await send(['ask', id], (options) => askAboutSignal({ path: { id }, ...options }), again);
    if (answer) say(<Text id="signalAsked" />);
    // Somebody may have been faster, and that is what the page has to show.
    else await again();
  };
  const show = (next: Open | undefined) => {
    forgetFailure();
    setOpen(next);
  };
  const small = (words: TextId, next: Open, isDanger = false) => (
    <button
      type="button"
      className={`small-button ${isDanger ? 'danger' : 'plain'}`}
      disabled={!online}
      onClick={() => show(next)}
    >
      <Text id={words} />
    </button>
  );
  const save = async (reason: string) => {
    if (!open) return;
    const path = { id };
    const done = await send<unknown>(
      [open, reason],
      (options): Promise<{ data?: unknown; error?: unknown }> => {
        if (open.at === 'warn') return warnFromSignal({ path, body: { words: reason }, ...options });
        if (open.at === 'close') return closeSignal({ path, body: { reason }, ...options });
        const whom = { id: open.whom.id };
        return open.whom.side === 'captain'
          ? suspendCaptain({ path: whom, body: { reason, paper: null, signalId: id }, ...options })
          : suspendCustomer({ path: whom, body: { reason, signalId: id }, ...options });
      },
      again,
    );
    if (done === undefined) return again();
    say(
      <Text
        id={
          { warn: 'warningArrived', close: 'signalIsClosed', suspend: 'accountSuspended' }[open.at] as TextId
        }
      />,
    );
    show(undefined);
  };
  const [title, question] = !open
    ? [null, null]
    : open.at === 'warn'
      ? [
          <Text key="title" id="warningTo" />,
          { text: 'readsTheseWords', reasons: [`warn_${pattern}`], go: 'sendTheWarning' },
        ]
      : open.at === 'close'
        ? [
            <Text key="title" id="nothingInIt" />,
            { text: 'closeSignalWhat', reasons: ['signal_hasReason', 'signal_ourMistake'], go: 'closeIt' },
          ]
        : [
            <Text key="title" id="suspendWhom" values={{ name: open.whom.name }} />,
            {
              text: 'suspendWhat',
              reasons: pattern === 'phone' ? ['why_double'] : ['why_outside', 'why_notReal', 'why_double'],
              go: 'suspendAccount',
            },
          ];
  return (
    <section className="ride-section" aria-labelledby="what-we-do">
      <h2 id="what-we-do">
        <Text id="whatWeDo" />
      </h2>
      <div className="card roomy decision">
        <p>
          <Text id={`maybe_${pattern}`} />
        </p>
        {!isDecided && signal.isGone && accounts.length === 0 && (
          <Notice kind="information">
            <Text id="personIsGone" />
          </Notice>
        )}
        {isDecided ? (
          <>
            <small className="quiet">
              <Text id="writtenBy" values={{ name: by ?? '' }} />
            </small>
            <p className="as-written" dir="auto">
              {reason}
            </p>
            {conversationId && mayAnswer && <ToConversation id={conversationId} />}
          </>
        ) : (
          <>
            <small className="quiet">
              {signal.isGone ? null : state === 'asked' ? (
                <Text id="askedBy" values={{ name: signal.askedBy ?? '' }} />
              ) : (
                <Text id="signalAskFirst" />
              )}
            </small>
            {!open && failure && <Notice kind="error">{whyNot(failure)}</Notice>}
            {mayAnswer &&
              !signal.isGone &&
              (state === 'asked' && conversationId ? (
                <Button onPress={() => goTo(`/conversations?with=${conversationId}`)}>
                  <Text id="openTheConversation" />
                </Button>
              ) : (
                <Button busy={isBusy && !open} offline={!online} onPress={ask}>
                  <Text id="askInConversation" />
                </Button>
              ))}
            <Button kind="secondary" offline={!online} onPress={() => show({ at: 'close' })}>
              <Text id="nothingInItButton" />
            </Button>
            {isCaptain && !signal.isGone && small('sendWarning', { at: 'warn' })}
            {accounts.length > 0 ? (
              <ul className="accounts">
                {accounts.map((account) => (
                  <li key={account.id}>
                    <b>{account.name}</b>
                    <small>
                      <Text id={sideOf(account.side)} />
                    </small>
                    {account.isGone ? (
                      <small>
                        <Text id="accountDeleted" />
                      </small>
                    ) : account.isSuspended ? (
                      <small>
                        <Text id="isSuspended" />
                      </small>
                    ) : (
                      maySuspend(person, account.side) &&
                      small('suspendHim', { at: 'suspend', whom: account }, true)
                    )}
                  </li>
                ))}
              </ul>
            ) : signal.isGone ? null : maySuspend(person, signal.person.side) ? (
              small('suspendHim', { at: 'suspend', whom: signal.person }, true)
            ) : (
              <small className="quiet">
                <Text id={isCaptain ? 'captainsWithReviewer' : 'customersWithSupport'} />
              </small>
            )}
          </>
        )}
      </div>
      <Sheet isOpen={open !== undefined} title={title} onClose={() => show(undefined)}>
        {open && question && (
          <Question
            key={open.at}
            text={<Text id={question.text as TextId} />}
            reasons={question.reasons as TextId[]}
            go={question.go as TextId}
            isDanger={open.at === 'suspend'}
            {...(open.at === 'warn' && { own: 'wordsForCaptain' as const, most: MOST_IN_WARNING })}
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

const ToConversation = ({ id }: { id: string }) => (
  <button type="button" className="small-button plain" onClick={() => goTo(`/conversations?with=${id}`)}>
    <Text id="openTheConversation" />
  </button>
);
