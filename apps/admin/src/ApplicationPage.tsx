import {
  type Application,
  type ApplicationPaper,
  acceptPaper,
  activateApplication,
  checkCar,
  correctApplication,
  eraseApplication,
  matchFace,
  photographPaper,
  readApplication,
  readCriminalRecord,
  rejectApplication,
  sendPaperBack,
  setInterview,
  showApplicantNumber,
} from '@nawaina/api-client';
import { Button, Icon, Nothing, Notice, Sheet, syrianDay, useOnline } from '@nawaina/web';
import { type ReactNode, useCallback, useEffect, useId, useRef, useState } from 'react';
import { goTo } from './address.ts';
import {
  longMoment,
  type PaperKind,
  PaperState,
  paperName,
  partsOf,
  printedDay,
  since,
  standsOn,
} from './captains.tsx';
import { DateFields } from './DateFields.tsx';
import { InterviewForm } from './InterviewForm.tsx';
import { useKept } from './kept.ts';
import { whichDay } from './money.tsx';
import { AboutFields, aboutOf, bodyOf } from './OfficeForm.tsx';
import { Decision, mistakeInDate, PaperViewer } from './PaperViewer.tsx';
import type { OnePageProps } from './pages.ts';
import {
  Avatar,
  Check,
  LoadingCards,
  NotOpened,
  NotRefreshed,
  OfflineBar,
  PhoneNumber,
  useToast,
} from './parts.tsx';
import { smallPicture } from './picture.ts';
import { Beginning, Question } from './Question.tsx';
import { type Failure, failureText, GIVE_UP_ON_PICTURES_AFTER_MS } from './request.tsx';
import { Text, type TextId, textOf } from './texts.ts';
import { useLastAnswer } from './use-last-answer.ts';
import { useSend } from './use-send.ts';

/** One applicant, from the first paper to the decision (F037). */
export function ApplicationPage({ id, person, onEnded }: OnePageProps) {
  const send = useCallback((signal: AbortSignal) => readApplication({ path: { id }, signal }), [id]);
  const { data, at, failure, again } = useLastAnswer<Application>(send, onEnded);
  const online = useOnline();
  // Somebody erased it while it stood here.
  const isGone = failure?.problem?.code === 'not_found';
  return (
    <>
      <OfflineBar at={at} />
      {isGone ? (
        <div className="card">
          <Nothing
            picture={<Icon name="captain" />}
            title={<Text id="noSuchApplication" />}
            text={<Text id="noSuchApplicationWhat" />}
          >
            <Button kind="secondary" onPress={() => goTo('/captains')}>
              <Text id="toCaptains" />
            </Button>
          </Nothing>
        </div>
      ) : data ? (
        <>
          <NotRefreshed failure={failure} onRetry={again} />
          <Review first={data} again={again} reader={person.name} onEnded={onEnded} />
        </>
      ) : failure ? (
        <NotOpened failure={failure} onRetry={again} />
      ) : (
        online && <LoadingCards />
      )}
    </>
  );
}

type Open =
  | { at: 'paper'; kind: ApplicationPaper['kind'] }
  /** With the version that was looked at (AC-13). */
  | { at: 'sendBack'; kind: ApplicationPaper['kind']; seen: number }
  | { at: 'consent' | 'returned' | 'interview' | 'activate' | 'reject' | 'erase' | 'correct' };
/** They all mean that what stands on this page is old. */
const OLD = ['application_changed', 'application_closed', 'transition_refused', 'date_not_valid'];
const STEPS = ['step_papers', 'step_interview', 'step_car', 'step_agreement', 'step_activate'] as const;

type ReviewProps = {
  first: Application;
  again: () => Promise<void>;
  reader: string;
  onEnded: () => void;
};
function Review({ first, again, reader, onEnded }: ReviewProps) {
  const [now, setNow] = useState(first);
  useEffect(() => setNow(first), [first]);
  const [open, setOpen] = useState<Open>();
  const [hasChanged, setHasChanged] = useState(false);
  const [number, setNumber] = useState<string>();
  const { say, toast } = useToast();
  const [, setErased] = useKept('erased', false);
  const online = useOnline();
  const papersTitle = useId();
  const meetingTitle = useId();
  const carTitle = useId();
  const isOld = useCallback(() => {
    setHasChanged(true);
    setOpen(undefined);
    again();
  }, [again]);
  const {
    send,
    isBusy: isSending,
    failure,
    forgetFailure,
  } = useSend(onEnded, ({ code = '' }) => {
    if (code !== 'not_found' && !OLD.includes(code)) return false;
    isOld();
    return true;
  });
  const show = (next: Open | undefined) => {
    forgetFailure();
    setOpen(next);
  };
  const { id, version, papers, stage } = now;
  const path = { id };
  const { car } = now;
  const name = `${now.firstName} ${now.lastName}`;

  /** Every change answers with the application as it is then. */
  const change = async (
    about: unknown,
    make: Parameters<typeof send<Application>>[1],
    done?: ReactNode,
  ): Promise<Application | undefined> => {
    const answer = await send<Application>([version, about], make);
    if (!answer) return undefined;
    setNow(answer);
    setHasChanged(false);
    if (done) say(done);
    return answer;
  };
  const photographing = usePhotographs({
    applicationId: id,
    send,
    onKept: setNow,
    onAll: (kind) => say(<Text id={kind === 'signedConsent' ? 'consentKept' : 'pictureKept'} />),
  });
  // Also between two pictures, or another press would take the place of the next one.
  const isBusy = isSending || photographing.kind !== undefined;
  const photograph = (kind: PaperKind) => {
    if (!online) return say(<Text id="offlinePhotographs" />, false);
    if (isBusy) return;
    if (kind === 'criminalRecord' && !now.hasSignedConsent) return show({ at: 'consent' });
    forgetFailure();
    photographing.begin(kind, papers.find((one) => one.kind === kind)?.arrived ?? []);
  };
  const openPaper = (kind: ApplicationPaper['kind']) =>
    online ? show({ at: 'paper', kind }) : say(<Text id="offlinePapers" />, false);

  const meanwhile = hasChanged && (
    <Notice kind="warning">
      <Text id="changedMeanwhileApplication" />
    </Notice>
  );
  if (now.state !== 'sent') {
    return (
      <>
        {meanwhile}
        <Decided
          application={now}
          name={name}
          onErase={now.state === 'rejected' ? () => show({ at: 'erase' }) : undefined}
        />
        {sheet()}
      </>
    );
  }

  const step = !now.canMeet ? 0 : !now.face ? 1 : !now.carCheck ? 2 : !now.agreement ? 3 : 4;
  const accepted = papers.filter(({ state, isValid }) => state === 'accepted' && isValid).length;
  const waits = papers.find(({ state }) => state === 'sent');
  const problem = failure && !open && <Notice kind="error">{failureText(failure)}</Notice>;

  return (
    <>
      <div className="ride-head person-head">
        <Avatar name={name} />
        <b>{name}</b>
        {car && (
          <span className="quiet">
            <Text
              id="aboutCar"
              values={{
                model: car.model,
                type:
                  car.type === 'taxi' ? (
                    textOf('yellowTaxi')
                  ) : (
                    <Text id="privateCarOf" values={{ colour: car.colour }} />
                  ),
                plate: car.plate,
              }}
            />{' '}
            <Text id={car.isOwn ? 'carIsHis' : 'carIsNotHis'} />
          </span>
        )}
        <PhoneNumber
          hiddenNumber={now.hiddenNumber}
          number={number}
          label="showApplicantNumber"
          isBusy={isBusy}
          onShow={async () => {
            const answer = await send('number', (options) => showApplicantNumber({ path, ...options }));
            if (!answer) return;
            setNumber(answer.number);
            say(<Text id="numberShown" />);
          }}
        />
        <button type="button" className="quiet-link" onClick={() => show({ at: 'correct' })}>
          <Text id="correct" />
        </button>
      </div>
      <Steps at={step} />
      {meanwhile}
      {now.suspendedBefore.map(({ app, reason, until }) => (
        <Notice key={app} kind="warning">
          <Text
            id={app === 'captain' ? 'wasSuspendedAsCaptain' : 'wasSuspendedAsCustomer'}
            values={{ reason, until: whichDay(until, new Date(now.today)) }}
          />
        </Notice>
      ))}
      {now.sameCar.map((other) => (
        <Notice key={other.id} kind="warning">
          <Text id="sameCar" values={{ name: other.name, since: since(other.since) }} />
        </Notice>
      ))}
      {problem}
      {photographing.mistake && (
        <Notice kind="error">
          <Text id={photographing.mistake} />
        </Notice>
      )}
      <div className="review">
        <section className="ride-section" aria-labelledby={papersTitle}>
          <div className="section-head">
            <h2 id={papersTitle}>
              <Text id="papersAccepted" values={{ done: accepted, all: papers.length }} />
            </h2>
            {waits && (
              <button type="button" className="small-button" onClick={() => openPaper(waits.kind)}>
                <Text id={accepted > 0 ? 'goOnReview' : 'beginReview'} />
              </button>
            )}
          </div>
          <ul className="papers">
            {papers.map((paper) => (
              <Paper
                key={paper.kind}
                paper={paper}
                isComing={photographing.kind === paper.kind}
                onOpen={() => openPaper(paper.kind)}
                onPhotograph={() => photograph(paper.kind)}
                onReturned={() => show({ at: 'returned' })}
              />
            ))}
          </ul>
        </section>
        <div className="review-side">
          <section className="ride-section" aria-labelledby={meetingTitle}>
            <h2 id={meetingTitle}>
              <Text id="interviewTitle" />
            </h2>
            <div className="card roomy">
              {now.interview ? (
                <>
                  <p className="pair">
                    <span>
                      <Text id="appointment" />
                    </span>{' '}
                    <b>{longMoment(now.interview.at)}</b>
                  </p>
                  {now.interview.note && (
                    <p className="quiet">
                      <Text id="wroteHim" values={{ note: now.interview.note }} />
                    </p>
                  )}
                </>
              ) : now.officeAddress ? (
                <p className="quiet">
                  <Text id="callFirst" />
                </p>
              ) : null}
              {now.officeAddress ? (
                <button
                  type="button"
                  className={`small-button ${now.canMeet && !now.interview ? '' : 'plain'}`.trim()}
                  disabled={!now.canMeet}
                  onClick={() => show({ at: 'interview' })}
                >
                  <Text id={now.interview ? 'changeAppointment' : 'setAppointment'} />
                </button>
              ) : (
                <Notice kind="warning">
                  <Text id="noAddress" />
                </Notice>
              )}
              {/* A later step keeps the one before it from being taken away, never from being done again. */}
              <Check
                isOn={now.face !== null}
                isOff={!online || isBusy || !now.canMeet || (now.face !== null && now.carCheck !== null)}
                onChange={(isDone) =>
                  change(['face', isDone], (options) =>
                    matchFace({ path, body: { version, isDone }, ...options }),
                  )
                }
              >
                <Text id="faceMatches" />
                <DoneBy done={now.face} />
              </Check>
            </div>
          </section>
          <section className="ride-section" aria-labelledby={carTitle}>
            <h2 id={carTitle}>
              <Text id="carAndAgreement" />
            </h2>
            <div className="card roomy">
              <p className="quiet">
                <Text id="carList" />
              </p>
              <Check
                isOn={now.carCheck !== null}
                isOff={
                  !online ||
                  isBusy ||
                  !now.canMeet ||
                  !now.face ||
                  (now.carCheck !== null && now.agreement !== null)
                }
                onChange={(isDone) =>
                  change(['car', isDone], (options) =>
                    checkCar({ path, body: { version, isDone }, ...options }),
                  )
                }
              >
                <Text id="carIsGood" />
                <DoneBy done={now.carCheck} />
              </Check>
              {now.agreement && (
                <p className="kept-paper">
                  <Icon name="document" />
                  <span>
                    <b>{paperName('agreement')}</b>
                    <small>
                      <Text
                        id="agreementBy"
                        values={{ name: now.agreement.by, when: syrianDay(new Date(now.agreement.at)) }}
                      />
                    </small>
                  </span>
                </p>
              )}
              <button
                type="button"
                className="small-button plain with-icon"
                disabled={!online || !now.carCheck || isBusy}
                aria-busy={photographing.kind === 'agreement'}
                onClick={() => photograph('agreement')}
              >
                <Icon name="camera" />
                <Text id={now.agreement ? 'photographAgreementAgain' : 'photographAgreement'} />
              </button>
            </div>
          </section>
          <Button
            offline={!online}
            missing={stage === 'ready' ? undefined : <Text id={missingFor(now)} />}
            onPress={() => show({ at: 'activate' })}
          >
            <Text id="activate" />
          </Button>
          <div className="actions">
            <button type="button" className="quiet-link" onClick={() => show({ at: 'reject' })}>
              <Text id="reject" />
            </button>
            <button type="button" className="quiet-link" onClick={() => show({ at: 'erase' })}>
              <Text id="eraseIt" />
            </button>
          </div>
        </div>
      </div>
      {photographing.input}
      {sheet()}
      {toast}
    </>
  );

  function sheet() {
    const paper = open && 'kind' in open ? papers.find(({ kind }) => kind === open.kind) : undefined;
    return (
      <Sheet isOpen={open !== undefined} title={titleOf(open, name)} onClose={() => show(undefined)}>
        {open?.at === 'paper' && paper?.id ? (
          <PaperViewer
            key={paper.id}
            id={paper.id}
            kind={paper.kind}
            reader={reader}
            at={<Text id="paperAt" values={{ at: papers.indexOf(paper) + 1, all: papers.length }} />}
            of={standsOn(paper.kind, name, car)}
            onEnded={onEnded}
            onGone={isOld}
          >
            {(seen) =>
              (paper.state === 'sent' || paper.state === 'accepted') && (
                <Decision
                  paper={paper}
                  dates={now}
                  hasNext={papers.some(({ state, id: other }) => state === 'sent' && other !== paper.id)}
                  isBusy={isBusy}
                  failure={failure}
                  onAskAnother={() => show({ at: 'sendBack', kind: paper.kind, seen })}
                  onAccept={async (date) => {
                    const { id: document, kind } = paper;
                    const isCorrection = paper.state === 'accepted';
                    const answer = await change(
                      ['accept', document, seen, date],
                      (options) =>
                        acceptPaper({
                          ...{ path: { id: document as string }, body: { version: seen, date } },
                          ...options,
                        }),
                      isCorrection ? (
                        <Text id="dateSaved" />
                      ) : (
                        <Text id="accepted" values={{ paper: paperName(kind) }} />
                      ),
                    );
                    if (!answer) return;
                    const next = answer.papers.find(({ state }) => state === 'sent');
                    setOpen(next && !isCorrection ? { at: 'paper', kind: next.kind } : undefined);
                  }}
                />
              )
            }
          </PaperViewer>
        ) : open?.at === 'sendBack' && paper?.id ? (
          <Question
            text={<Text id="whatLacksWhat" values={{ paper: paperName(paper.kind) }} />}
            reasons={['notClear', 'isOver', 'nameDiffers']}
            go="askAnother"
            isBusy={isBusy}
            failure={failure}
            onGo={async (reason) => {
              const body = { version: open.seen, reason };
              const answer = await change(
                ['sendBack', paper.id, body],
                (options) => sendPaperBack({ path: { id: paper.id as string }, body, ...options }),
                <Text id="askedAgain" values={{ paper: paperName(paper.kind) }} />,
              );
              if (answer) setOpen(undefined);
            }}
          />
        ) : open?.at === 'consent' ? (
          <>
            <p>
              <Text id="consentWhat" />
            </p>
            <Button
              offline={!online}
              onPress={() => {
                show(undefined);
                photograph('signedConsent');
              }}
            >
              <Text id="photographConsent" />
            </Button>
            <Button kind="quiet" onPress={() => show({ at: 'returned' })}>
              <Text id="readAndReturned" />
            </Button>
          </>
        ) : open?.at === 'returned' ? (
          <Returned
            application={now}
            isBusy={isBusy}
            failure={failure}
            onDate={async (date) => {
              const answer = await change(
                ['returned', date],
                (options) => readCriminalRecord({ path, body: { version, date }, ...options }),
                <Text id="dateSaved" />,
              );
              if (answer) setOpen(undefined);
            }}
          />
        ) : open?.at === 'interview' ? (
          <InterviewForm
            application={now}
            isBusy={isBusy}
            failure={failure}
            onChosen={async (chosen) => {
              const answer = await change(
                ['interview', chosen],
                (options) => setInterview({ path, body: { version, ...chosen }, ...options }),
                <Text id="appointmentKept" />,
              );
              if (answer) setOpen(undefined);
            }}
          />
        ) : open?.at === 'correct' ? (
          <Correct
            application={now}
            isBusy={isBusy}
            failure={failure}
            onSave={async (about) => {
              const answer = await change(
                ['correct', about],
                (options) => correctApplication({ path, body: { version, ...about }, ...options }),
                <Text id="corrected" />,
              );
              if (answer) setOpen(undefined);
            }}
          />
        ) : open?.at === 'activate' ? (
          <Question
            text={<Text id="activateWhat" />}
            go="activateHim"
            isBusy={isBusy}
            failure={failure}
            onGo={async () => {
              const answer = await change('activate', (options) =>
                activateApplication({ path, body: { version }, ...options }),
              );
              if (answer) setOpen(undefined);
            }}
          />
        ) : open?.at === 'reject' ? (
          <Question
            text={<Text id="rejectWhat" />}
            reasons={['rejectCar', 'rejectPapers']}
            go="reject"
            isDanger
            isBusy={isBusy}
            failure={failure}
            onGo={async (reason) => {
              const answer = await change(['reject', reason], (options) =>
                rejectApplication({ path, body: { version, reason }, ...options }),
              );
              if (answer) setOpen(undefined);
            }}
          />
        ) : open?.at === 'erase' ? (
          <Question
            text={<Text id="eraseWhat" />}
            go="eraseNow"
            isDanger
            isBusy={isBusy}
            failure={failure}
            onGo={() =>
              send(
                ['erase', version],
                (options) => eraseApplication({ path, body: { version }, ...options }),
                () => {
                  setErased(true);
                  goTo('/captains', { instead: true });
                },
              )
            }
          />
        ) : null}
      </Sheet>
    );
  }
}

function titleOf(open: Open | undefined, name: string): ReactNode {
  if (!open) return '';
  switch (open.at) {
    case 'paper':
      return paperName(open.kind);
    case 'sendBack':
      return <Text id="whatLacks" />;
    case 'consent':
      return <Text id="consentTitle" />;
    case 'returned':
      return <Text id="returnedTitle" />;
    case 'interview':
      return <Text id="whenMeet" />;
    case 'correct':
      return <Text id="correctTitle" />;
    case 'activate':
      return <Text id="activateTitle" values={{ name }} />;
    case 'reject':
      return <Text id="rejectTitle" />;
    case 'erase':
      return <Text id="eraseTitle" values={{ name }} />;
  }
}

/** What the main button says as long as it cannot be pressed. */
function missingFor({ stage }: Application): TextId {
  switch (stage) {
    case 'sentBack':
    case 'expired':
    case 'car':
    case 'agreement':
    case 'criminalRecord':
      return `missing_${stage}`;
    case 'interview':
    case 'face':
      return 'missing_face';
    case 'papers':
      return 'missing_pictures';
    default:
      return 'missing_papers';
  }
}

const Steps = ({ at }: { at: number }) => (
  <ol className="steps" aria-label={textOf('steps')}>
    {STEPS.map((step, place) => (
      <li
        key={step}
        data-state={place < at ? 'done' : place === at ? 'now' : 'later'}
        aria-current={place === at ? 'step' : undefined}
      >
        <i aria-hidden="true">{place < at ? <Icon name="check" /> : place + 1}</i>
        <Text id={step} />
        {place < at && <span className="only-heard">، {textOf('stepDone')}</span>}
      </li>
    ))}
  </ol>
);

const DoneBy = ({ done }: { done: Application['face'] }) =>
  done && (
    <small>
      <Text id="doneBy" values={{ name: done.by, when: syrianDay(new Date(done.at)) }} />
    </small>
  );

type PaperProps = {
  paper: ApplicationPaper;
  isComing: boolean;
  onOpen: () => void;
  onPhotograph: () => void;
  onReturned: () => void;
};
/** One paper that this application needs. The picture itself never stands here, because opening it is logged. */
function Paper({ paper, isComing, onOpen, onPhotograph, onReturned }: PaperProps) {
  const { kind, state, date, day, reason, pictures, arrived, isReturned } = paper;
  const isThere = state === 'sent' || state === 'accepted' || state === 'sentBack';
  const name = paperName(kind);
  const verb: TextId =
    state === 'arriving' ? 'photographRest' : state === 'sentBack' ? 'photographAgain' : 'photographIt';
  const icon = kind === 'portrait' ? 'account' : kind === 'carPhotos' ? 'captain' : ('document' as const);
  const next = partsOf(kind).find((_, at) => !arrived.includes(at + 1));
  const below = () => {
    if (isComing) return <Text id="picturesSent" />;
    if (state === 'sentBack') return reason;
    if (state === 'arriving') {
      return <Text id="partsLeft" values={{ arrived: arrived.length, count: pictures, part: next }} />;
    }
    if (isReturned) return <Text id="returned" />;
    if (state !== 'accepted') return undefined;
    if (date) {
      return <Text id={day === 'issued' ? 'issuedOn' : 'endsOn'} values={{ date: printedDay(date) }} />;
    }
    if (pictures === 1) return <Text id="onePicture" />;
    return <Text id={pictures === 2 ? 'pictures_two' : 'pictures_few'} values={{ count: pictures }} />;
  };
  const words = below();
  return (
    <li className="card paper" data-state={state} aria-busy={isComing}>
      {isReturned ? (
        <button type="button" className="paper-picture" onClick={onReturned}>
          <Icon name={icon} />
          <span>
            <Text id="correctDate" />
          </span>
        </button>
      ) : (
        <button
          type="button"
          className="paper-picture"
          aria-label={
            isThere
              ? textOf('openPaperOf', { paper: name })
              : textOf('photographPaperOf', { verb: textOf(verb), paper: name })
          }
          onClick={isThere ? onOpen : onPhotograph}
        >
          <Icon name={icon} />
          <span>
            <Icon name={isThere ? 'show' : 'camera'} />
            <Text id={isThere ? 'openPaper' : verb} />
          </span>
        </button>
      )}
      <b>{name}</b>
      {words && <small className="quiet">{words}</small>}
      <PaperState paper={paper} />
      {state === 'sentBack' && (
        <button type="button" className="small-button plain with-icon" onClick={onPhotograph}>
          <Icon name="camera" />
          <Text id="photographAgain" />
        </button>
      )}
    </li>
  );
}

type Photographs = {
  applicationId: string;
  send: ReturnType<typeof useSend>['send'];
  onKept: (application: Application) => void;
  onAll: (kind: PaperKind) => void;
};
/** The camera or the files of this device, whichever the browser offers. One picture after the other. */
function usePhotographs({ applicationId, send, onKept, onAll }: Photographs) {
  const input = useRef<HTMLInputElement>(null);
  const wanted = useRef<{ kind: PaperKind; parts: number[] }>(undefined);
  const [kind, setKind] = useState<PaperKind>();
  const [mistake, setMistake] = useState<'pictureUnreadable'>();

  const begin = (next: PaperKind, arrived: number[]) => {
    const element = input.current;
    if (!element) return;
    const all = partsOf(next).map((_, at) => at + 1);
    const missing = all.filter((part) => !arrived.includes(part));
    // Of one that was sent back all of them are taken again.
    const parts = missing.length > 0 ? missing : all;
    wanted.current = { kind: next, parts };
    element.multiple = parts.length > 1;
    setMistake(undefined);
    element.click();
  };
  const keep = async (files: File[]) => {
    const { kind: of, parts } = wanted.current ?? {};
    if (!of || !parts || files.length === 0) return;
    setKind(of);
    try {
      for (const [at, file] of files.slice(0, parts.length).entries()) {
        const picture = await smallPicture(file, of === 'portrait');
        if (!picture) return setMistake('pictureUnreadable');
        const body = { applicationId, kind: of, part: parts[at] as number, picture };
        const answer = await send<Application>(
          body,
          (options) => photographPaper({ body, ...options }),
          onKept,
          GIVE_UP_ON_PICTURES_AFTER_MS,
        );
        if (!answer) return;
      }
      onAll(of);
    } finally {
      setKind(undefined);
    }
  };
  return {
    begin,
    /** What is on its way now. */
    kind,
    mistake,
    input: (
      <input
        ref={input}
        type="file"
        accept="image/*"
        hidden
        onChange={(event) => {
          const files = [...(event.target.files ?? [])];
          // Or the same file cannot be chosen twice.
          event.target.value = '';
          keep(files);
        }}
      />
    ),
  };
}

type Sending = { isBusy: boolean; failure: Failure | undefined };

/** For a person who refuses that a picture of the record is kept (LAW-7). */
function Returned({
  application,
  isBusy,
  failure,
  onDate,
}: Sending & { application: Application; onDate: (date: string) => void }) {
  const first = application.papers.find(({ kind }) => kind === 'criminalRecord')?.date;
  const [date, setDate] = useState(first ?? '');
  const mistake = mistakeInDate('issued', date, application);
  return (
    <Question
      text={<Text id="returnedWhat" />}
      go="saveDate"
      missing={!date ? <Text id="writeDate" /> : mistake ? <Text id="dateNotAccepted" /> : undefined}
      isBusy={isBusy}
      failure={failure}
      onGo={() => onDate(date)}
    >
      <DateFields
        label={<Text id="whenIssued" />}
        first={first ?? null}
        onChange={setDate}
        isWrong={Boolean(mistake)}
      />
      {mistake && <Notice kind="error">{mistake}</Notice>}
    </Question>
  );
}

type CorrectProps = Sending & {
  application: Application;
  onSave: (about: NonNullable<ReturnType<typeof bodyOf>>) => void;
};
function Correct({ application, isBusy, failure, onSave }: CorrectProps) {
  const [about, setAbout] = useState(() => aboutOf(application));
  const body = bodyOf(about, application);
  const { firstName, lastName, car } = application;
  const isSame =
    body &&
    body.firstName === firstName &&
    body.lastName === lastName &&
    (['type', 'model', 'plate', 'colour', 'isOwn'] as const).every((one) => body.car[one] === car?.[one]);
  return (
    <>
      <Beginning />
      <Question
        text={<Text id="correctWhat" />}
        go="saveCorrection"
        missing={!body ? <Text id="needsNameAndCar" /> : isSame ? <Text id="nothingChanged" /> : undefined}
        isBusy={isBusy}
        failure={failure}
        onGo={() => body && onSave(body)}
      >
        <AboutFields about={about} onChange={setAbout} />
      </Question>
    </>
  );
}

type DecidedProps = { application: Application; name: string; onErase: (() => void) | undefined };
/** After the decision nothing is left to do here. */
const Decided = ({ application: { state, decision, captainId }, name, onErase }: DecidedProps) => (
  <div className="card">
    <Nothing
      picture={<Icon name={state === 'activated' ? 'success' : 'captain'} />}
      title={<Text id={state === 'activated' ? 'isCaptainNow' : 'isRejected'} values={{ name }} />}
      text={
        <Text
          id={state === 'activated' ? 'isCaptainNowWhat' : 'isRejectedWhat'}
          values={{ reason: decision?.reason }}
        />
      }
    >
      <Button onPress={() => goTo('/captains?show=all')}>
        <Text id="toAllCaptains" />
      </Button>
      {captainId && (
        <Button kind="quiet" onPress={() => goTo(`/captains/${captainId}`)}>
          <Text id="openFile" />
        </Button>
      )}
      {onErase && (
        <Button kind="quiet" onPress={onErase}>
          <Text id="eraseIt" />
        </Button>
      )}
    </Nothing>
  </div>
);
