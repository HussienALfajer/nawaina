import { type LogPage as Lines, readLog } from '@nawaina/api-client';
import {
  amount,
  Button,
  dayAndMonth,
  Notice,
  signed,
  syrianDay,
  syrianTime,
  useBusy,
  useOnline,
} from '@nawaina/web';
import { type ReactNode, useCallback, useMemo, useState } from 'react';
import { ChangeWords } from './AleppoPrices.tsx';
import { goTo, useAddress } from './address.ts';
import { CURRENCY_OF_SYRIA, lastFreeDay, Rate, startOf, TermValue } from './money.tsx';
import type { PageProps } from './pages.ts';
import { Avatar, LoadingTable, NotOpened, OfflineBar, TableOf } from './parts.tsx';
import { ask, hasFailed } from './request.tsx';
import { counted } from './rides.tsx';
import { isText, Text, textOf } from './texts.ts';
import { useLastAnswer } from './use-last-answer.ts';
import { momentOf } from './versions.tsx';

type Line = Lines['lines'][number];

/** Only the kinds that are written today. Each slice that writes another one adds it here. */
const KINDS = ['access', 'people', 'team', 'money', 'settings', 'city'] as const;
type Kind = (typeof KINDS)[number];
const isKind = (kind: string | null): kind is Kind => KINDS.includes(kind as Kind);

export function LogPage({ onEnded }: PageProps) {
  const address = useAddress();
  const online = useOnline();
  const kind = address.searchParams.get('kind');
  const who = address.searchParams.get('who') || undefined;
  const query = useMemo(() => ({ ...(isKind(kind) && { kind }), ...(who && { who }) }), [kind, who]);
  const send = useCallback((signal: AbortSignal) => readLog({ query, signal }), [query]);
  const { data, at, isLoading, failure, again } = useLastAnswer<Lines>(send, onEnded);

  /** A filter is not a page of its own, so the back button does not stop at each of them. */
  const filterBy = (name: 'kind' | 'who', value: string | undefined) => {
    const next = new URL(address);
    if (value) next.searchParams.set(name, value);
    else next.searchParams.delete(name);
    goTo(next.pathname + next.search, { instead: true });
  };

  return (
    <>
      <OfflineBar at={at} />
      <Notice kind="information">
        <Text id="logFixed" />
      </Notice>
      <div className="filters">
        <fieldset className="chips" aria-label={textOf('kind')} disabled={!online}>
          {[undefined, ...KINDS].map((one) => (
            <button
              key={one ?? 'all'}
              type="button"
              aria-pressed={(isKind(kind) ? kind : undefined) === one}
              onClick={() => filterBy('kind', one)}
            >
              <Text id={one ?? 'all'} />
            </button>
          ))}
        </fieldset>
        <select
          aria-label={textOf('who')}
          value={who ?? ''}
          disabled={!online}
          onChange={(event) => filterBy('who', event.target.value)}
        >
          <option value="">{textOf('everybody')}</option>
          {data?.people.map(({ id, name }) => (
            <option key={id} value={id}>
              {name}
            </option>
          ))}
        </select>
      </div>
      {failure ? (
        <NotOpened failure={failure} onRetry={again} />
      ) : data ? (
        // Begins anew with every answer, and with it the older lines.
        <LogLines key={at?.getTime()} first={data} query={query} isLoading={isLoading} onEnded={onEnded} />
      ) : (
        online && <LoadingTable />
      )}
    </>
  );
}

type LogLines = PageProps & { first: Lines; query: { kind?: Kind; who?: string }; isLoading: boolean };

function LogLines({ first, query, isLoading, onEnded }: LogLines) {
  const [older, setOlder] = useState<Lines[]>([]);
  const { isBusy, begin, end } = useBusy();
  const [failure, setFailure] = useState<Parameters<typeof NotOpened>[0]['failure']>();
  const online = useOnline();
  const lines = [first, ...older].flatMap((page) => page.lines);
  const next = (older.at(-1) ?? first).next;

  const readOn = async () => {
    if (!next || !begin()) return;
    setFailure(undefined);
    const answer = await ask((signal) => readLog({ query: { ...query, before: next }, signal }));
    end();
    if (!hasFailed(answer)) setOlder((pages) => [...pages, answer]);
    else if (answer.problem?.code === 'signed_out') onEnded();
    else setFailure(answer);
  };

  return (
    <>
      <TableOf
        label={textOf('log')}
        look="log-table"
        columns={['when', 'who', 'what'].map((id) => textOf(id as 'when' | 'who' | 'what'))}
        rows={lines.map((line) => ({
          id: line.id,
          cells: [
            <When key="when" at={line.at} />,
            <Who key="who" line={line} />,
            <What key="what" line={line} />,
          ],
        }))}
        icon="log"
        nothing={<Text id="nothingHere" />}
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

function When({ at }: { at: string }) {
  const moment = new Date(at);
  const [day, time] = [syrianDay(moment), syrianTime(moment)];
  return (
    <time dateTime={at} dir="ltr">
      {day === syrianDay(new Date()) ? time : `${day} ${time}`}
    </time>
  );
}

const Who = ({ line: { who } }: { line: Line }) =>
  who ? (
    <span className="person">
      <Avatar name={who.name} />
      <b>{who.name}</b>
    </span>
  ) : (
    <Text id="onServer" />
  );

const SETTINGS_IN_MONEY = ['manualEntryLimit', 'topUpMax', 'waitingMinutePrice'];
const named = (id: string | undefined): ReactNode => (id && isText(id) ? <Text id={id} /> : id);
const shownValue = (setting: string | undefined, value: number | undefined, text: string | undefined) => {
  if (value === undefined) return text ? named(text) : <Text id="nothing" />;
  if (setting === 'agentShare') return <Rate of={value} />;
  return setting && SETTINGS_IN_MONEY.includes(setting) ? amount(value) : value;
};

/** Some actions have more than one sentence. */
function sentenceOf({ action, reason, whose, isOn, complaint, signal, objection, minutesAgo }: Line): string {
  if (action === 'setting_changed' && !reason) return 'setting_changed_here';
  if (action === 'number_shown' && whose === 'captain') return 'number_shown_captain';
  if (action === 'alarm_number_shown' && whose === 'captain') return 'alarm_number_shown_captain';
  if (action === 'permission_changed') return isOn ? 'permission_on' : 'permission_off';
  if (action === 'ride_chat_read' && complaint) return 'complaint_chat_read';
  if (action === 'ride_chat_read' && objection) return 'objection_chat_read';
  if (action === 'door_changed' && isOn !== undefined) return isOn ? 'door_shown' : 'door_hidden';
  // Without an objection somebody was simply forgiven.
  if (action === 'penalty_waived' && objection) return 'penalty_cancelled';
  if (action === 'ride_cancelled' && minutesAgo) return 'ride_cancelled_before';
  if (action === 'lost_item_answered' && isOn === false) return 'lost_item_not_found';
  if (action === 'captain_warned' && signal) return 'captain_warned_signal';
  // The word of the state has this name already.
  if (action === 'signal_asked') return 'signal_was_asked';
  if (action === 'face_matched' && isOn === false) return 'face_unmatched';
  if (action === 'car_checked' && isOn === false) return 'car_unchecked';
  return action;
}

/** What was put right: an amount by hand, or what was taken back. */
type CorrectedProps = { kind: string; of: number; ride: string | undefined; complaint: string | undefined };
function Corrected({ kind, of, ride, complaint }: CorrectedProps) {
  const id = kind === 'amount' ? (of > 0 ? 'corrected_added' : 'corrected_taken') : `takesBack_${kind}`;
  return isText(id) ? <Text id={id} values={{ ride, complaint }} /> : kind;
}

function What({ line }: { line: Line }) {
  const { action, permission, subject, setting, old, new: now, reason, who, channel } = line;
  const { oldText, newText, area, startsAt, ride, role, about, document, amount: of } = line;
  const { changed, share, terms, corrected, complaint, signal, objection, minutesAgo, aleppo } = line;
  const shareWas = (value: number | null) =>
    value === null ? <Text id="sameForAll" /> : <Rate of={value} />;
  const sentence = sentenceOf(line);
  return (
    <>
      {isText(sentence) ? (
        <Text
          id={sentence}
          values={{
            permission: named(permission),
            role: named(role),
            // An applicant who was erased has only a number left.
            name: [subject?.name, about].filter(Boolean).join('، '),
            document: named(document && `paper_${document}`),
            setting: named(setting),
            old: shownValue(setting, old, oldText),
            new: shownValue(setting, now, newText),
            reason,
            amount:
              of !== undefined &&
              (corrected ? (
                <span className="one-line">
                  <bdi dir="ltr">{signed(of)}</bdi> {CURRENCY_OF_SYRIA}
                </span>
              ) : (
                amount(of)
              )),
            corrected: corrected && (
              <Corrected kind={corrected} of={of ?? 0} ride={ride} complaint={complaint} />
            ),
            area: named(area),
            ride,
            complaint,
            signal,
            objection,
            // Of a ride that was cancelled for somebody who called.
            time: minutesAgo !== undefined && counted('minute', minutesAgo),
            pays: of ? <Text id="hePays" values={{ amount: amount(of) }} /> : <Text id="hePaysNothing" />,
            startsAt: startsAt && momentOf(startsAt),
            parts: changed
              ?.map((part) => `part_${part}`)
              .map((id) => (isText(id) ? textOf(id) : id))
              .join('، '),
          }}
        />
      ) : (
        action
      )}
      {share && (
        <>
          {' '}
          <Text id="agentShareChanged" values={{ old: shareWas(share.old), new: shareWas(share.new) }} />
        </>
      )}
      {aleppo && (
        <ul className="changes">
          {aleppo
            // A point that is gone is named once, without its two prices.
            .filter(({ part, new: is }) => is !== null || part === 'taxi')
            .map(({ point, part, old: was, new: is }) => (
              <li key={`${point} ${part}`}>
                <ChangeWords
                  change={{
                    ...(point !== null && { point: { id: point, name: point } }),
                    ...{ part, old: was ?? undefined, now: is ?? undefined },
                  }}
                />
              </li>
            ))}
        </ul>
      )}
      {terms && terms.length > 0 && (
        <>
          {' '}
          {terms.map(({ part, old: was, new: is }, at) => (
            <span key={part}>
              {at > 0 && '، '}
              {named(`term_${part}`)}{' '}
              <Text
                id="insteadOf"
                values={{ new: <TermValue part={part} of={is} />, old: <TermValue part={part} of={was} /> }}
              />
            </span>
          ))}
          .
        </>
      )}
      {action.startsWith('terms_') && startsAt && (
        <>
          {' '}
          {action === 'terms_free_until' ? (
            <Text
              id="logLastFreeDay"
              values={{ date: dayAndMonth(lastFreeDay(startsAt), { withYear: true }) }}
            />
          ) : (
            <Text id="logTermsFrom" values={{ date: startOf(startsAt) }} />
          )}
        </>
      )}
      {who && channel === 'command' && (
        <small>
          {' '}
          <Text id="byCommand" />
        </small>
      )}
    </>
  );
}
