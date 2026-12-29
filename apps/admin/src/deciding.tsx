import {
  type ApplicationPaper,
  acceptNewerPaper,
  acceptOtherCar,
  type CaptainName,
  type DecidedPaper,
  keepSuspension,
  type NewerToReview,
  type NewSuspension,
  type OpenedAppeal,
  type OtherCarToReview,
  openAppeal,
  type PortraitToReview,
  rejectOtherCar,
  restoreCaptain,
  type StaffPerson,
  type Suspension,
  sendNewerPaperBack,
  suspendCaptain,
} from '@nawaina/api-client';
import { Button, Notice, Sheet, useOnline } from '@nawaina/web';
import { type ReactNode, useCallback, useEffect, useRef, useState } from 'react';
import { mayDecide, type PaperKind, paperName, standsOn } from './captains.tsx';
import { Decision, PaperViewer, PictureView } from './PaperViewer.tsx';
import { useToast } from './parts.tsx';
import { Beginning, Question } from './Question.tsx';
import { ask, type Failure, failureText, GIVE_UP_ON_PICTURES_AFTER_MS, hasFailed } from './request.tsx';
import { Text, type TextId, textOf } from './texts.ts';
import { useSend } from './use-send.ts';

type NewerPaper = {
  at: 'paper';
  id: string;
  kind: PaperKind;
  day: ApplicationPaper['day'];
  captain: CaptainName;
  car?: { model: string; plate: string };
  /** As it was accepted already, for whoever corrects it. */
  accepted?: { date: string | null };
  /** Those of the same car that wait too. */
  next: NewerPaper[];
};
type Open =
  /** `ended`: the papers that have, and whether the question came from the line of one. */
  | { at: 'suspend'; captain: CaptainName; ended?: PaperKind[]; isAboutPaper?: boolean }
  | { at: 'restore'; suspension: Suspension; isAfterPaper?: boolean }
  | { at: 'keep' | 'picture'; suspension: Suspension }
  | NewerPaper
  /** With the version that was looked at. */
  | { at: 'sendBack'; id: string; kind: PaperKind; seen: number }
  | { at: 'acceptCar' | 'rejectCar'; car: OtherCarToReview }
  | { at: 'portraits'; portrait: PortraitToReview };

/** They all mean that somebody or something else was faster. */
const OLD = [
  ...['application_changed', 'application_closed', 'transition_refused', 'not_found'],
  // The 48 hours passed while the question stood open. The page then says whose it is.
  'appeal_with_owner',
];

/** The newer one of a paper that ends. */
export const newerPaper = (
  captain: CaptainName,
  kind: PaperKind,
  { id }: NewerToReview,
  car?: NewerPaper['car'],
): NewerPaper => ({
  ...{ at: 'paper', id, kind, captain, next: [], day: kind === 'portrait' ? null : 'ends' },
  ...(car && { car }),
});

/** One paper of another car, and after it the others that nobody has looked at. */
export function paperOfCar({ captain, car, papers }: OtherCarToReview, chosen: ApplicationPaper): NewerPaper {
  const asked = (paper: ApplicationPaper): NewerPaper => ({
    ...{ at: 'paper', id: paper.id as string, kind: paper.kind, day: paper.day, captain, car, next: [] },
    ...(paper.state === 'accepted' && { accepted: { date: paper.date } }),
  });
  const others = papers.filter(({ state, id }) => state === 'sent' && id && id !== chosen.id);
  return { ...asked(chosen), next: others.map(asked) };
}

type Props = {
  person: StaffPerson;
  onEnded: () => void;
  /** In Syria, by the clock of the server. Only where papers are looked at. */
  today?: string;
  /** Reads again what stands on the page. */
  again: () => Promise<unknown>;
};

/** What a reviewer decides about a captain who works, each in a sheet over the page that shows it (F047). */
export function useDeciding({ person, onEnded, today = '', again }: Props) {
  const [open, setOpen] = useState<Open>();
  const [hasChanged, setHasChanged] = useState(false);
  const { say, toast } = useToast();
  const online = useOnline();
  const isOld = useCallback(() => {
    setHasChanged(true);
    setOpen(undefined);
    again();
  }, [again]);
  const { send, isBusy, failure, forgetFailure } = useSend(onEnded, ({ code = '' }) => {
    if (!OLD.includes(code)) return false;
    isOld();
    return true;
  });
  const show = (next: Open | undefined) => {
    // No picture comes without a line, and the press says so at once.
    const needsLine = next && ['paper', 'picture', 'portraits'].includes(next.at);
    if (needsLine && !online) return say(<Text id="offlinePapers" />, false);
    forgetFailure();
    setOpen(next);
  };
  /** Sends one decision. The page is read again before the sheet closes, so that it never shows the old state. */
  const decide = async <Data,>(
    about: unknown,
    make: Parameters<typeof send<Data>>[1],
    done: ReactNode,
    next?: (answer: Data) => Open | undefined,
  ) => {
    await send<Data>([open?.at, about], make, async (answer) => {
      setHasChanged(false);
      await again();
      setOpen(next?.(answer));
      say(done);
    });
  };

  const question = { isBusy, failure };
  const sheet = () => {
    switch (open?.at) {
      case 'suspend': {
        const { captain, ended = [], isAboutPaper } = open;
        // Of several the captain has to read which one.
        const isOne = ended.length < 2;
        const named = isOne ? [] : ended.map((kind) => textOf('why_ended_which', { paper: paperName(kind) }));
        const others: TextId[] = ['why_complaints', 'why_price'];
        return (
          <Question
            {...question}
            text={<Text id="suspendQuestion" />}
            named={named}
            reasons={isOne ? ['why_ended', ...others] : others}
            go="suspendHim"
            isDanger
            onGo={(reason) => {
              // A reason that is ready may be written on: it stays about its paper.
              const isOther = others.some((one) => reason.startsWith(textOf(one)));
              const isPaper = reason.startsWith(textOf('why_ended')) || (isAboutPaper && !isOther);
              const paper = isOne
                ? isPaper && ended[0]
                : ended[named.findIndex((words) => reason.startsWith(words))];
              const body = { reason, paper: paper || null } as NewSuspension;
              decide(
                [captain.id, body],
                (options) => suspendCaptain({ path: { id: captain.id }, body, ...options }),
                <Text id="suspendedNow" />,
              );
            }}
          />
        );
      }
      case 'restore': {
        const { captain, version } = open.suspension;
        return (
          <Question
            {...question}
            text={<Text id={open.isAfterPaper ? 'restoreAfterPaper' : 'restoreQuestion'} />}
            go="restoreHim"
            onGo={() =>
              decide(
                [captain.id, version],
                (options) => restoreCaptain({ path: { id: captain.id }, body: { version }, ...options }),
                <Text id="restoredNow" />,
              )
            }
          />
        );
      }
      case 'keep': {
        const { appeal, version } = open.suspension;
        return (
          <Question
            {...question}
            text={<Text id="keepQuestion" />}
            reasons={['keep_price', 'keep_unclear']}
            go="sendAnswer"
            onGo={(words) => {
              const body = { version, words };
              const path = { id: appeal?.id as string };
              decide(
                [path, body],
                (options) => keepSuspension({ path, body, ...options }),
                <Text id="answeredNow" />,
              );
            }}
          />
        );
      }
      case 'picture':
        return (
          <AppealPicture suspension={open.suspension} reader={person.name} onEnded={onEnded} onGone={isOld} />
        );
      case 'paper': {
        const { id, kind, day, captain, car, accepted, next } = open;
        return (
          <PaperViewer
            key={id}
            id={id}
            kind={kind}
            reader={person.name}
            of={standsOn(kind, captain.name, car)}
            onEnded={onEnded}
            onGone={isOld}
          >
            {(seen) => (
              <Decision
                paper={{ state: accepted ? 'accepted' : 'sent', day, date: accepted?.date ?? null }}
                dates={{ today, oldestRecord: today }}
                hasNext={next.length > 0}
                isBusy={isBusy}
                failure={failure}
                onAskAnother={() => show({ at: 'sendBack', id, kind, seen })}
                onAccept={(date) => {
                  const body = { version: seen, date };
                  decide<DecidedPaper>(
                    [id, body],
                    (options) => acceptNewerPaper({ path: { id }, body, ...options }),
                    accepted ? (
                      <Text id="dateSaved" />
                    ) : (
                      <Text id="accepted" values={{ paper: paperName(kind) }} />
                    ),
                    ({ suspension }) => {
                      // Accepting a paper brings nobody back by itself (CAP-20).
                      if (suspension && mayDecide(suspension, person)) {
                        return { at: 'restore', suspension, isAfterPaper: true };
                      }
                      const [first, ...rest] = accepted ? [] : next;
                      return first && { ...first, next: rest };
                    },
                  );
                }}
              />
            )}
          </PaperViewer>
        );
      }
      case 'sendBack': {
        const { id, kind, seen } = open;
        return (
          <Question
            {...question}
            text={<Text id="getsReason" />}
            reasons={kind === 'portrait' ? ['notClear', 'notHisFace'] : ['notClear', 'isOver', 'nameDiffers']}
            go="askAnother"
            onGo={(reason) => {
              const body = { version: seen, reason };
              decide(
                [id, body],
                (options) => sendNewerPaperBack({ path: { id }, body, ...options }),
                <Text id="reasonSent" />,
              );
            }}
          />
        );
      }
      case 'acceptCar': {
        const { id, version } = open.car;
        return (
          <Question
            {...question}
            text={<Text id="checkedQuestion" />}
            go="changeIt"
            onGo={() =>
              decide(
                [id, version],
                (options) => acceptOtherCar({ path: { id }, body: { version }, ...options }),
                <Text id="changedNow" />,
              )
            }
          />
        );
      }
      case 'rejectCar': {
        const { id, version } = open.car;
        return (
          <Question
            {...question}
            text={<Text id="whyNotWhat" />}
            reasons={['not_car', 'not_papers']}
            go="send"
            onGo={(reason) => {
              const body = { version, reason };
              decide(
                [id, body],
                (options) => rejectOtherCar({ path: { id }, body, ...options }),
                <Text id="reasonSent" />,
              );
            }}
          />
        );
      }
      case 'portraits':
        return (
          <Portraits
            {...{ portrait: open.portrait, reader: person.name, isBusy, failure, onEnded }}
            onGone={isOld}
            onAccept={(version) => {
              const { id } = open.portrait.newer;
              const body = { version, date: null };
              decide(
                [id, body],
                (options) => acceptNewerPaper({ path: { id }, body, ...options }),
                <Text id="changedNow" />,
              );
            }}
            onAskAnother={(seen) =>
              show({ at: 'sendBack', id: open.portrait.newer.id, kind: 'portrait', seen })
            }
          />
        );
      default:
        return null;
    }
  };

  return {
    show,
    say,
    /** Above what has changed. */
    meanwhile: hasChanged && (
      <Notice kind="warning">
        <Text id="changedMeanwhileCaptain" />
      </Notice>
    ),
    sheet: (
      <>
        <Sheet isOpen={open !== undefined} title={titleOf(open)} onClose={() => show(undefined)}>
          {sheet()}
        </Sheet>
        {toast}
      </>
    ),
  };
}

function titleOf(open: Open | undefined): ReactNode {
  switch (open?.at) {
    case 'suspend':
      return <Text id="suspendTitle" values={{ name: open.captain.name }} />;
    case 'restore':
      return <Text id="restoreTitle" values={{ name: open.suspension.captain.name }} />;
    case 'keep':
      return <Text id="keepTitle" />;
    case 'picture':
      return <Text id="appealPicture" values={{ name: open.suspension.captain.name }} />;
    case 'paper':
      return paperName(open.kind);
    case 'sendBack':
      return <Text id={open.kind === 'portrait' ? 'whatLacksPortrait' : 'whatLacks'} />;
    case 'acceptCar':
      return <Text id="checkedTitle" />;
    case 'rejectCar':
      return <Text id="whyNot" />;
    case 'portraits':
      return <Text id="newPortrait" />;
    default:
      return '';
  }
}

type PictureProps = { suspension: Suspension; reader: string; onEnded: () => void; onGone: () => void };
/** What a captain photographed for the appeal. That it was opened stands in the log (INV-10). */
function AppealPicture({ suspension: { appeal, captain }, reader, onEnded, onGone }: PictureProps) {
  const [picture, setPicture] = useState<string>();
  const [failure, setFailure] = useState<Failure>();
  const id = appeal?.id as string;
  const calls = useRef({ onEnded, onGone });
  calls.current = { onEnded, onGone };
  const isGone = useRef(false);
  const load = useCallback(async () => {
    setFailure(undefined);
    const answer = await ask<OpenedAppeal>(
      (signal) => openAppeal({ path: { id }, signal }),
      GIVE_UP_ON_PICTURES_AFTER_MS,
    );
    if (isGone.current) return;
    if (!hasFailed(answer) && answer.picture) setPicture(answer.picture);
    else if (!hasFailed(answer) || answer.problem?.code === 'not_found') calls.current.onGone();
    else if (answer.problem?.code === 'signed_out') calls.current.onEnded();
    else setFailure(answer);
  }, [id]);
  useEffect(() => {
    isGone.current = false;
    load();
    return () => {
      isGone.current = true;
    };
  }, [load]);
  return (
    <>
      <Beginning />
      <p className="as-written">{appeal?.words}</p>
      {failure ? (
        <>
          <Notice kind="error">{failureText(failure)}</Notice>
          <Button kind="secondary" onPress={load}>
            <Text id="tryAgain" />
          </Button>
        </>
      ) : (
        <PictureView
          picture={picture}
          reader={reader}
          name={textOf('appealPicture', { name: captain.name })}
        />
      )}
      {picture && (
        <p className="quiet small">
          <Text id="loggedOpen" />
        </p>
      )}
    </>
  );
}

type PortraitsProps = {
  portrait: PortraitToReview;
  reader: string;
  isBusy: boolean;
  failure: Failure | undefined;
  onEnded: () => void;
  onGone: () => void;
  onAccept: (seen: number) => void;
  onAskAnother: (seen: number) => void;
};
/** The one that customers see now and the new one, beside each other. */
function Portraits(props: PortraitsProps) {
  const { portrait, reader, isBusy, failure, onEnded, onGone, onAccept, onAskAnother } = props;
  const [seen, setSeen] = useState<number>();
  const online = useOnline();
  const shared = { kind: 'portrait', reader, isOfPair: true, onEnded, onGone } as const;
  const { presentId, newer, captain } = portrait;
  return (
    <>
      <Beginning />
      <p>
        <b>{captain.name}</b>
      </p>
      <div className="both">
        {presentId && (
          <section>
            <h3>
              <Text id="presentOne" />
            </h3>
            <PaperViewer {...shared} id={presentId} />
          </section>
        )}
        <section>
          <h3>
            <Text id="newOne" />
          </h3>
          <PaperViewer {...shared} id={newer.id} onOpened={setSeen} />
        </section>
      </div>
      {seen !== undefined && (
        <>
          <p className="quiet small">
            <Text id="loggedOpen" />
          </p>
          {failure && <Notice kind="error">{failureText(failure)}</Notice>}
          <Button busy={isBusy} offline={!online} onPress={() => onAccept(seen)}>
            <Text id="agree" />
          </Button>
          <Button kind="secondary" onPress={() => onAskAnother(seen)}>
            <Text id="askAnother" />
          </Button>
        </>
      )}
    </>
  );
}
