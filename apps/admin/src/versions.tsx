// What approving prices and approving borders have in common.
import { Notice, textOf as sharedTextOf, syrianDay, syrianTime } from '@nawaina/web';
import type { ReactNode } from 'react';
import type { Failure } from './request.tsx';
import { failureText } from './request.tsx';
import { Text, type TextId, textOf } from './texts.ts';

export type Start = 'now' | 'midnight' | 'sunday';
const STARTS = ['now', 'midnight', 'sunday'] as const;

/** `27/12/2026 00:00`, in Syria. */
export const momentOf = (at: string): string => `${syrianDay(new Date(at))} ${syrianTime(new Date(at))}`;

/** When each start is, by the clock of the server. */
export type Starts = { midnight: string; sunday: string };
type Choice = {
  start: Start;
  onChoose: (start: Start) => void;
  rises: boolean;
  starts: Starts | undefined;
  waiting: { startsAt: string }[];
};

/** INV-8: what makes a ride dearer is announced first, so "now" cannot be chosen. */
export const StartChoice = ({ start, onChoose, rises, starts, waiting }: Choice) => (
  <>
    <fieldset className="chips wrapping" aria-label={textOf('startsWhen')}>
      {STARTS.map((one) => (
        <button
          key={one}
          type="button"
          aria-pressed={start === one}
          disabled={rises && one === 'now'}
          onClick={() => onChoose(one)}
        >
          <Text id={one} />
        </button>
      ))}
    </fieldset>
    {rises && (
      <p className="quiet">
        <Text id="risesLater" />
      </p>
    )}
    {starts && start !== 'now' && (
      <p>
        <Text id="startsAtMoment" values={{ when: momentOf(starts[start]) }} />
      </p>
    )}
    <WhatWaits start={start} starts={starts} waiting={waiting} />
  </>
);

/** What was approved before and has not started: it ends this one, or this one takes its place. */
function WhatWaits({ start, starts, waiting }: Pick<Choice, 'start' | 'starts' | 'waiting'>) {
  if (!starts) return null;
  const begins = start === 'now' ? 0 : Date.parse(starts[start]);
  const later = waiting.find(({ startsAt }) => Date.parse(startsAt) > begins);
  const same = waiting.find(({ startsAt }) => Date.parse(startsAt) === begins);
  return (
    <>
      {same && (
        <p>
          <Text id="takesItsPlace" />
        </p>
      )}
      {later && (
        <Notice kind="warning">
          <Text id="waitingComesAfter" values={{ when: momentOf(later.startsAt) }} />
        </Notice>
      )}
    </>
  );
}

/** Why approving did not work. Everything that was typed is still there. */
export const NotApproved = ({ failure }: { failure: Failure }) => (
  <Notice kind="error">
    {failure.problem?.reason === 'rises_now' ? <Text id="risesMeanwhile" /> : failureText(failure)}
  </Notice>
);

type Version = { id: string; startsAt: string; savedAt: string; madeBy: { name: string } };
type History<One extends Version> = {
  versions: One[];
  what: (version: One, at: number) => ReactNode;
  title?: TextId;
  none?: TextId;
};

/** Without it nothing can be approved, so it can be asked for again. */
export const NotWorkedOut = ({ failure, onRetry }: { failure: Failure; onRetry: () => void }) => (
  <>
    <NotApproved failure={failure} />
    <button type="button" className="small-button plain" onClick={onRetry}>
      {sharedTextOf('retry')}
    </button>
  </>
);

/** Who approved what and when. Nobody can change it, so nothing here can be pressed. */
export const History = <One extends Version>({
  versions,
  what,
  title = 'history',
  none = 'noHistory',
}: History<One>) => (
  <section className="card roomy">
    <h2>
      <Text id={title} />
    </h2>
    {versions.length === 0 ? (
      <p className="quiet">
        <Text id={none} />
      </p>
    ) : (
      <ul className="history" aria-label={textOf(title)}>
        {versions.map((version, at) => (
          <li key={version.id}>
            <time dateTime={version.savedAt} dir="ltr">
              {momentOf(version.savedAt)}
            </time>
            <span>
              <b>{version.madeBy.name}</b>
              {'، '}
              {version.startsAt > version.savedAt ? (
                <Text id="startedAt" values={{ when: momentOf(version.startsAt) }} />
              ) : (
                <Text id="startedAtOnce" />
              )}{' '}
              {what(version, at)}
            </span>
          </li>
        ))}
      </ul>
    )}
  </section>
);
