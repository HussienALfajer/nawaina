import {
  answerConversation,
  type ConversationMessage,
  type ConversationPage,
  type ConversationRow,
  readConversation,
} from '@nawaina/api-client';
import { dayInWords, Icon, Nothing, Notice, syrianDate, syrianTime, useOnline } from '@nawaina/web';
import {
  Fragment,
  type KeyboardEvent,
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  useSyncExternalStore,
} from 'react';
import { goTo, useAddress } from './address.ts';
import { useConversations } from './conversations.ts';
import { useKept } from './kept.ts';
import type { PersonalPageProps } from './pages.ts';
import { Avatar, LoadingCards, NotOpened, NotRefreshed, OfflineBar, Pill } from './parts.tsx';
import { ask, failureText, hasFailed } from './request.tsx';
import { Text, textOf } from './texts.ts';
import { useLastAnswer } from './use-last-answer.ts';
import { useSend } from './use-send.ts';

const AGAIN_AFTER = 3_000;
const MOST = 500;
/** So near to the end somebody reads the last message, and the next one may move the page. */
const NEAR_END = 90;

/** As wide as the list and one conversation side by side need. */
const wide = matchMedia('(width > 1080px)');
const useWide = () =>
  useSyncExternalStore(
    (changed) => {
      wide.addEventListener('change', changed);
      return () => wide.removeEventListener('change', changed);
    },
    () => wide.matches,
  );

const open = (id: string, instead = false) => goTo(`/conversations?with=${id}`, { instead });

/** «المحادثات»: everybody who wrote to the team, whoever waits longest first (AC-5). */
export function ConversationsPage({ person, onEnded }: PersonalPageProps) {
  const { data, at, failure, again } = useConversations();
  const online = useOnline();
  const isWide = useWide();
  const chosen = useAddress().searchParams.get('with');
  const first = data?.conversations[0]?.id;
  // Chosen once: the list goes on changing its order under the conversation that is open.
  useEffect(() => {
    if (isWide && !chosen && first) open(first, true);
  }, [isWide, chosen, first]);
  return (
    <>
      <OfflineBar at={at} />
      {data ? (
        <>
          <NotRefreshed failure={failure} onRetry={again} />
          {data.conversations.length === 0 && !chosen ? (
            <div className="card">
              <Nothing
                picture={<Icon name="messages" />}
                title={<Text id="nobodyWrote" />}
                text={<Text id="nobodyWroteWhat" />}
              />
            </div>
          ) : (
            <div className="inbox" data-open={chosen !== null}>
              {(isWide || !chosen) && <People rows={data.conversations} now={data.now} chosen={chosen} />}
              {chosen && <Conversation key={chosen} id={chosen} {...{ person, onEnded, isWide }} />}
            </div>
          )}
        </>
      ) : failure ? (
        <NotOpened failure={failure} onRetry={again} />
      ) : (
        online && <LoadingCards />
      )}
    </>
  );
}

type PeopleProps = { rows: ConversationRow[]; now: string; chosen: string | null };
const People = ({ rows, now, chosen }: PeopleProps) => (
  <ul className="card people-writing" aria-label={textOf('conversationsPage')}>
    {rows.map(({ id, side, name, text, isOurs, lastAt, waitsSince }) => (
      <li key={id}>
        <button type="button" aria-current={id === chosen ? 'true' : undefined} onClick={() => open(id)}>
          <Avatar name={name} />
          <span>
            <b>
              {name}{' '}
              <small>
                <Text id={side === 'captain' ? 'captainWrites' : 'passenger'} />
              </small>
            </b>
            <small className="last-words" dir="auto">
              {text === null ? (
                <Text id="wasErased" />
              ) : isOurs ? (
                <Text id="teamSaid" values={{ text }} />
              ) : (
                text
              )}
            </small>
          </span>
          <span className="since">
            {waitsSince && (
              <Pill kind="warn">
                <Text id="waitsForReply" />
              </Pill>
            )}
            <small>
              <When at={waitsSince ?? lastAt} now={now} />
            </small>
          </span>
        </button>
      </li>
    ))}
  </ul>
);

/** The time of today, and the day of everything before. */
function When({ at, now }: { at: string; now: string }) {
  const day = syrianDate(new Date(at));
  return day === syrianDate(new Date(now)) ? (
    <time>{syrianTime(new Date(at))}</time>
  ) : (
    <span>{dayInWords(day, new Date(now))}</span>
  );
}

type ConversationProps = {
  id: string;
  person: PersonalPageProps['person'];
  onEnded: () => void;
  isWide: boolean;
};
function Conversation({ id, person, onEnded, isWide }: ConversationProps) {
  const read = useCallback(
    (signal: AbortSignal, byItself: boolean) =>
      readConversation({ path: { id }, query: byItself ? { byItself: 'true' } : {}, signal }),
    [id],
  );
  const { data, failure, again } = useLastAnswer<ConversationPage>(read, onEnded, AGAIN_AFTER);
  const online = useOnline();
  const back = !isWide && (
    <button type="button" className="quiet-link" onClick={() => goTo('/conversations')}>
      <Text id="allConversations" />
    </button>
  );
  if (!data) {
    return (
      <div className="conversation-coming">
        {back}
        {failure?.problem?.code === 'not_found' ? (
          <div className="card">
            <Nothing picture={<Icon name="messages" />} title={<Text id="noSuchConversation" />} text="" />
          </div>
        ) : failure ? (
          <NotOpened failure={failure} onRetry={again} />
        ) : (
          online && <LoadingCards />
        )}
      </div>
    );
  }
  return (
    <section className="card conversation" aria-labelledby="with-whom">
      {back}
      <h2 id="with-whom">{data.name}</h2>
      {data.side === 'customer' && person.permissions.includes('suspendCustomers') && (
        <button type="button" className="quiet-link" onClick={() => goTo(`/customers/${data.personId}`)}>
          <Text id="openCustomerFile" />
        </button>
      )}
      <NotRefreshed failure={failure} onRetry={again} />
      <Talk page={data} />
      <Answer page={data} again={again} onEnded={onEnded} />
    </section>
  );
}

function Talk({ page }: { page: ConversationPage }) {
  const { id, messages, hasOlder, now } = page;
  const [older, setOlder] = useState<{ messages: ConversationMessage[]; hasOlder: boolean }>();
  const [isBusy, setBusy] = useState(false);
  const online = useOnline();
  const box = useRef<HTMLDivElement>(null);
  const isAtEnd = useRef(true);
  // The page of the last ones moves on, and what was read before stays above it without a gap or a repeat.
  const known = useRef(new Map<number, ConversationMessage>());
  for (const message of [...(older?.messages ?? []), ...messages]) known.current.set(message.number, message);
  const all = [...known.current.values()].sort((one, other) => one.number - other.number);
  const last = all.at(-1)?.number;
  const first = all[0]?.number;
  // biome-ignore lint/correctness/useExhaustiveDependencies: a new message is why it moves
  useLayoutEffect(() => {
    if (isAtEnd.current && box.current) box.current.scrollTop = box.current.scrollHeight;
  }, [last]);
  // Also when the window becomes lower.
  useEffect(() => {
    const seen = box.current;
    if (!seen) return;
    const resized = new ResizeObserver(() => {
      if (isAtEnd.current) seen.scrollTop = seen.scrollHeight;
    });
    resized.observe(seen);
    return () => resized.disconnect();
  }, []);
  const showOlder = async () => {
    if (first === undefined || isBusy) return;
    setBusy(true);
    const answer = await ask<ConversationPage>((signal) =>
      readConversation({ path: { id }, query: { before: first }, signal }),
    );
    setBusy(false);
    if (!hasFailed(answer)) setOlder({ messages: answer.messages, hasOlder: answer.hasOlder });
  };
  let day = '';
  return (
    <div
      className="talk talk-box"
      role="log"
      aria-label={textOf('conversationsPage')}
      // biome-ignore lint/a11y/noNoninteractiveTabindex: what scrolls has to be reached by the keyboard
      tabIndex={0}
      ref={box}
      onScroll={({ currentTarget: { scrollTop, scrollHeight, clientHeight } }) => {
        isAtEnd.current = scrollHeight - scrollTop - clientHeight < NEAR_END;
      }}
    >
      {(older?.hasOlder ?? hasOlder) && (
        <button
          type="button"
          className="small-button plain"
          disabled={!online || isBusy}
          aria-busy={isBusy}
          onClick={showOlder}
        >
          <Text id="older" />
        </button>
      )}
      {all.length === 0 && (
        <p className="quiet">
          <Text id="wasErased" />
        </p>
      )}
      {all.map(({ number, by, name, isMe, text, sentAt }) => {
        const itsDay = syrianDate(new Date(sentAt));
        const isNewDay = itsDay !== day;
        day = itsDay;
        return (
          <Fragment key={number}>
            {isNewDay && <p className="talk-day">{dayInWords(itsDay, new Date(now))}</p>}
            <p className="bubble" data-by={by}>
              {by === 'team' && <b>{isMe ? <Text id="you" /> : name}</b>}
              <span dir="auto">{text}</span>
              <time>{syrianTime(new Date(sentAt))}</time>
            </p>
          </Fragment>
        );
      })}
    </div>
  );
}

type AnswerProps = { page: ConversationPage; again: () => Promise<void>; onEnded: () => void };
function Answer({ page: { id, firstName, messages }, again, onEnded }: AnswerProps) {
  const [typed, setTyped] = useKept(`answer ${id}`, '');
  const { send, isBusy, failure, forgetFailure } = useSend(onEnded);
  const { again: listAgain } = useConversations();
  const online = useOnline();
  const isTooLong = [...typed.trim()].length > MOST;
  const canSend = online && !isBusy && typed.trim() !== '' && !isTooLong;
  const seen = messages.at(-1)?.number ?? 0;
  const say = async (text: string, isTyped: boolean) => {
    const answered = await send(
      { answer: id, text },
      (options) => answerConversation({ path: { id }, body: { text, seen }, ...options }),
      // The page shows it before another one can be sent.
      again,
    );
    if (!answered) return;
    void listAgain();
    // Whatever was typed while the answer was on its way stays.
    if (isTyped) setTyped((now) => (now.trim() === text ? '' : now));
  };
  const onKey = (event: KeyboardEvent) => {
    if (event.key !== 'Enter' || event.shiftKey || event.nativeEvent.isComposing) return;
    event.preventDefault();
    if (canSend) void say(typed.trim(), true);
  };
  return (
    <div className="answering">
      <fieldset className="chips" aria-label={textOf('readyAnswers')}>
        {(['readyHello', 'readyLooking', 'readyRefunded'] as const).map((ready) => {
          const words = textOf(ready, { name: firstName });
          return (
            <button key={ready} type="button" disabled={!online || isBusy} onClick={() => say(words, false)}>
              {words}
            </button>
          );
        })}
      </fieldset>
      {failure && <Notice kind="error">{failureText(failure)}</Notice>}
      <div className="answer-line">
        <textarea
          rows={1}
          aria-label={textOf('writeMessage')}
          placeholder={textOf('writeMessage')}
          aria-invalid={isTooLong}
          value={typed}
          onChange={(event) => {
            setTyped(event.target.value);
            forgetFailure();
          }}
          onKeyDown={onKey}
        />
        <button
          type="button"
          className="round-send"
          aria-label={textOf('send')}
          aria-busy={isBusy}
          disabled={!canSend}
          onClick={() => say(typed.trim(), true)}
        >
          <Icon name="forward" />
        </button>
      </div>
      <p className="wrong" role="status">
        {isTooLong && <Text id="messageTooLong" />}
      </p>
    </div>
  );
}
