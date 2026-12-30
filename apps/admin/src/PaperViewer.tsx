import { type ApplicationPaper, type OpenedPaper, openPaper } from '@nawaina/api-client';
import { Button, Notice, syrianTime, useOnline } from '@nawaina/web';
import { type MouseEvent, type ReactNode, useCallback, useEffect, useRef, useState } from 'react';
import { flushSync } from 'react-dom';
import { longDay, type PaperKind, paperName, partsOf, printedDay } from './captains.tsx';
import { DateFields } from './DateFields.tsx';
import { Chips } from './parts.tsx';
import { Beginning } from './Question.tsx';
import { ask, type Failure, failureText, GIVE_UP_ON_PICTURES_AFTER_MS, hasFailed } from './request.tsx';
import { Text, textOf } from './texts.ts';

/** What of the date makes a paper worthless. */
export function mistakeInDate(
  day: ApplicationPaper['day'],
  date: string,
  { today, oldestRecord }: { today: string; oldestRecord: string },
): ReactNode {
  if (!day || !date) return undefined;
  if (day === 'ends') return date < today ? <Text id="paperEnded" /> : undefined;
  if (date > today) return <Text id="dateAhead" />;
  if (date >= oldestRecord) return undefined;
  return <Text id="recordTooOld" values={{ date: printedDay(oldestRecord) }} />;
}

type PictureProps = {
  /** In Base64, as soon as it is there. */
  picture: string | undefined;
  name: string;
  reader: string;
};
/** A picture that nobody may pass on: who looked at it, and when, lies over all of it. */
export function PictureView({ picture, name, reader }: PictureProps) {
  const [isBig, setBig] = useState(false);
  const [now] = useState(() => new Date());
  const toZoom = useRef<HTMLButtonElement>(null);
  /** What was pressed stays in the middle. */
  const zoom = (event: MouseEvent) => {
    const button = toZoom.current;
    const view = button?.closest('.paper-view');
    if (!button || !view) return;
    const before = button.getBoundingClientRect();
    // The keyboard presses no place.
    const isPlace = event.detail > 0;
    const across = isPlace ? (event.clientX - before.left) / before.width : 0.5;
    const down = isPlace ? (event.clientY - before.top) / before.height : 0.5;
    flushSync(() => setBig(!isBig));
    const [after, frame] = [button.getBoundingClientRect(), view.getBoundingClientRect()];
    view.scrollBy(
      after.left + across * after.width - (frame.left + frame.width / 2),
      after.top + down * after.height - (frame.top + frame.height / 2),
    );
  };

  const mark = `${reader}، ${longDay(now)}، ${syrianTime(now)}`;
  return (
    <div className="paper-view" data-big={isBig} aria-busy={!picture}>
      {picture ? (
        <div>
          <img
            // JPEG or WebP, as it was sent.
            src={`data:image/${picture.startsWith('UklGR') ? 'webp' : 'jpeg'};base64,${picture}`}
            alt={name}
            draggable={false}
          />
          <span className="paper-marks" aria-hidden="true">
            {[1, 2, 3, 4, 5, 6].map((place) => (
              <i key={place}>{mark}</i>
            ))}
          </span>
          <button
            ref={toZoom}
            type="button"
            aria-label={textOf(isBig ? 'zoomPaperOut' : 'zoomPaperIn')}
            onClick={zoom}
          />
        </div>
      ) : (
        <>
          <span className="bone" aria-hidden="true" />
          <p className="only-heard" role="status">
            <Text id="opensPaper" />
          </p>
        </>
      )}
    </div>
  );
}

type Props = {
  id: string;
  kind: PaperKind;
  /** Whose name lies over the picture, so that a photograph of the screen says who took it. */
  reader: string;
  /** «الوثيقة 2 من 9.» */
  at?: ReactNode;
  /** The name or the car that has to stand on it. */
  of?: string;
  onEnded: () => void;
  /** Somebody else took it away meanwhile. */
  onGone: () => void;
  /** Two stand beside each other, and one line below them says that it was logged. */
  isOfPair?: boolean;
  /** Its picture is on the screen, in this version. */
  onOpened?: (version: number) => void;
  /** With the version that is seen here (AC-13). */
  children?: (version: number) => ReactNode;
};

/** One paper, large. That it was opened stands in the log before the picture comes (INV-10). */
export function PaperViewer(props: Props) {
  const { id, kind, reader, at, of, isOfPair, onOpened, onEnded, onGone, children } = props;
  const [paper, setPaper] = useState<OpenedPaper>();
  const [failure, setFailure] = useState<Failure>();
  const [part, setPart] = useState(0);
  const isGone = useRef(false);
  const calls = useRef({ onEnded, onGone, onOpened });
  calls.current = { onEnded, onGone, onOpened };

  const load = useCallback(async () => {
    setFailure(undefined);
    const answer = await ask<OpenedPaper>(
      (signal) => openPaper({ path: { id }, signal }),
      GIVE_UP_ON_PICTURES_AFTER_MS,
    );
    if (isGone.current) return;
    if (!hasFailed(answer)) {
      setPaper(answer);
      calls.current.onOpened?.(answer.version);
    } else if (answer.problem?.code === 'signed_out') calls.current.onEnded();
    else if (answer.problem?.code === 'not_found') calls.current.onGone();
    else setFailure(answer);
  }, [id]);
  useEffect(() => {
    isGone.current = false;
    load();
    return () => {
      isGone.current = true;
    };
  }, [load]);

  const parts = partsOf(kind);
  const picture = paper?.pictures[part];
  return (
    <>
      {!isOfPair && <Beginning />}
      {of && (
        <p>
          <b>{of}</b>
        </p>
      )}
      {failure ? (
        <>
          <Notice kind="error">{failureText(failure)}</Notice>
          <Button kind="secondary" onPress={load}>
            <Text id="tryAgain" />
          </Button>
        </>
      ) : (
        <PictureView picture={picture} reader={reader} name={`${paperName(kind)}، ${parts[part]}`} />
      )}
      {parts.length > 1 && (
        <Chips
          label={textOf('whichPart')}
          choices={parts.map((words, place) => ({ value: String(place), words }))}
          chosen={String(part)}
          onChoose={(place) => setPart(Number(place))}
        />
      )}
      {paper && !isOfPair && (
        <p className="quiet small">
          {at}
          <Text id="loggedOpen" />
        </p>
      )}
      {paper && children?.(paper.version)}
    </>
  );
}

type DecisionProps = {
  paper: Pick<ApplicationPaper, 'state' | 'day' | 'date'>;
  dates: { today: string; oldestRecord: string };
  hasNext: boolean;
  isBusy: boolean;
  failure: Failure | undefined;
  onAccept: (date: string | null) => void;
  onAskAnother: () => void;
};
/** The date on the paper is typed while it is read, because everything later depends on it. */
export function Decision(props: DecisionProps) {
  const { paper, dates, hasNext, isBusy, failure, onAccept, onAskAnother } = props;
  const [date, setDate] = useState(paper.date ?? '');
  const online = useOnline();
  const isAccepted = paper.state === 'accepted';
  const mistake = mistakeInDate(paper.day, date, dates);
  const isUnchanged = isAccepted && date === (paper.date ?? '');
  return (
    <>
      {paper.day && (
        <DateFields
          label={<Text id={paper.day === 'ends' ? 'whenEnds' : 'whenIssued'} />}
          first={paper.date}
          onChange={setDate}
          isWrong={Boolean(mistake)}
        />
      )}
      {mistake && <Notice kind="error">{mistake}</Notice>}
      {failure && <Notice kind="error">{failureText(failure)}</Notice>}
      {!isUnchanged && (
        <Button
          busy={isBusy}
          offline={!online}
          missing={
            paper.day && !date ? <Text id="writeDate" /> : mistake ? <Text id="dateNotAccepted" /> : undefined
          }
          onPress={() => onAccept(paper.day ? date : null)}
        >
          <Text id={isAccepted ? 'saveDate' : hasNext ? 'acceptAndNext' : 'acceptIt'} />
        </Button>
      )}
      <Button kind="secondary" onPress={onAskAnother}>
        <Text id="askAnother" />
      </Button>
    </>
  );
}
