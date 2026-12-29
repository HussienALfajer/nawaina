import { type ApplicantCar, type Application, openApplication, sendApplicantCode } from '@nawaina/api-client';
import { Button, Field, Notice, useOnline } from '@nawaina/web';
import { type ReactNode, useState } from 'react';
import { namesIn } from './captains.tsx';
import { useKept } from './kept.ts';
import type { PageProps } from './pages.ts';
import { Check, Chips } from './parts.tsx';
import { type Failure, failureText } from './request.tsx';
import { triesLeft } from './SignIn.tsx';
import { Text, textOf } from './texts.ts';
import { digitsOf, latin } from './typed.ts';
import { useSend } from './use-send.ts';

type About = {
  name: string;
  model: string;
  plate: string;
  type: ApplicantCar['type'];
  colour: string;
  isOwn: boolean;
};
const NOBODY: About = { name: '', model: '', plate: '', type: 'taxi', colour: '', isOwn: true };
/** What the server asks for, or nothing as long as something is missing. */
export function bodyOf(about: About, before?: Pick<Application, 'firstName' | 'lastName'>) {
  const isSame = before && about.name.trim() === `${before.firstName} ${before.lastName}`;
  const names = isSame ? { firstName: before.firstName, lastName: before.lastName } : namesIn(about.name);
  const [model, plate] = [about.model.trim(), latin(about.plate).trim()];
  const colour = about.type === 'taxi' ? textOf('yellow') : about.colour.trim();
  if (!names || !model || !plate || !colour) return undefined;
  return { ...names, car: { type: about.type, model, plate, colour, isOwn: about.isOwn } };
}
export const aboutOf = ({ firstName, lastName, car }: Application): About => ({
  ...NOBODY,
  ...(car && { ...car, colour: car.type === 'taxi' ? '' : car.colour }),
  name: `${firstName} ${lastName}`,
});

type FieldsProps = { about: About; onChange: (about: About) => void; children?: ReactNode };
/** What decides which papers are needed is asked before the first photograph. */
export function AboutFields({ about, onChange, children }: FieldsProps) {
  const set = (part: Partial<About>) => onChange({ ...about, ...part });
  return (
    <>
      <div className="fields-in-pairs">
        {children}
        <Field
          label={<Text id="nameAsOnCard" />}
          example={textOf('nameExample')}
          value={about.name}
          onChange={(name) => set({ name: name.slice(0, 80) })}
        />
        <Field
          label={<Text id="carAndYear" />}
          example={textOf('carExample')}
          value={about.model}
          onChange={(model) => set({ model: model.slice(0, 40) })}
        />
        <Field
          label={<Text id="plateLabel" />}
          example={textOf('plateExample')}
          value={about.plate}
          onChange={(plate) => set({ plate: plate.slice(0, 20) })}
        />
      </div>
      <div className="fields-in-pairs">
        <div className="labelled">
          <span aria-hidden="true">
            <Text id="itsType" />
          </span>
          <Chips
            label={textOf('itsType')}
            choices={[
              { value: 'taxi', words: <Text id="taxiShort" /> },
              { value: 'private', words: <Text id="privateShort" /> },
            ]}
            chosen={about.type}
            onChoose={(type) => set({ type })}
          />
        </div>
        <div className="labelled">
          <span aria-hidden="true">
            <Text id="whoseCar" />
          </span>
          <Chips
            label={textOf('whoseCar')}
            choices={[
              { value: 'own', words: <Text id="inHisName" /> },
              { value: 'other', words: <Text id="inAnothers" /> },
            ]}
            chosen={about.isOwn ? 'own' : 'other'}
            onChoose={(whose) => set({ isOwn: whose === 'own' })}
          />
        </div>
      </div>
      {about.type === 'private' && (
        <Field
          label={<Text id="itsColour" />}
          example={textOf('colourExample')}
          value={about.colour}
          onChange={(colour) => set({ colour: colour.slice(0, 20) })}
        />
      )}
    </>
  );
}

/** As people here write it, `0933 000 000`, in its clean form. */
function cleanNumber(typed: string): string {
  const number = latin(typed)
    .replace(/[^\d+]/g, '')
    .replace(/^00/, '+');
  if (number.startsWith('+')) return number;
  return `+963${number.replace(/^(963)?0?/, '')}`;
}

const mistakeInNumber = ({ problem }: Failure) => {
  if (problem?.code === 'validation_failed') return <Text id="numberWrong" />;
  if (problem?.code === 'too_many_messages') {
    return <Text id={problem.reason === 'number' ? 'tooManyCodes' : 'codesShared'} />;
  }
  if (problem?.code !== 'number_taken') return undefined;
  return <Text id={problem.reason === 'captain' ? 'numberOfCaptain' : 'numberApplied'} />;
};
const mistakeInCode = ({ problem }: Failure) => {
  if (problem?.code === 'code_wrong') {
    return (
      <>
        <Text id="codeIsWrong" /> {triesLeft(problem.triesLeft ?? 0)}
      </>
    );
  }
  const isOver = problem?.code === 'code_expired' || problem?.code === 'too_many_tries';
  return isOver ? <Text id="codeIsOld" /> : undefined;
};

/** Somebody came with their papers. The code proves that the number is theirs (F037). */
export function OfficeForm({
  onOpened,
  onEnded,
}: Pick<PageProps, 'onEnded'> & { onOpened: (application: Application) => void }) {
  // Kept until the application is open: a press beside the sheet must not cost a second code.
  const [about, setAbout] = useKept('office', NOBODY);
  const [typed, setTyped] = useKept('officeNumber', '');
  /** Where the code went. With another number a new one is needed. */
  const [sentTo, setSentTo] = useKept('officeSentTo', '');
  const [code, setCode] = useKept('officeCode', '');
  const [hasConsented, setConsented] = useState(false);
  const asking = useSend(onEnded);
  const opening = useSend(onEnded);
  const online = useOnline();
  const number = cleanNumber(typed);
  const body = bodyOf(about);
  const isSent = sentTo === number;
  const failure = asking.failure ?? opening.failure;
  const [numberMistake, codeMistake] = failure
    ? [mistakeInNumber(failure), mistakeInCode(failure)]
    : [undefined, undefined];
  const forget = () => {
    asking.forgetFailure();
    opening.forgetFailure();
  };

  const askForCode = async () => {
    forget();
    // Each press is a wish for a new code, unless the answer to the last one was lost.
    const answer = await asking.send({ number }, (options) =>
      sendApplicantCode({ body: { number }, ...options }),
    );
    if (!answer) return;
    setCode('');
    setSentTo(number);
  };
  const open = async () => {
    if (!body) return;
    forget();
    const whole = { ...body, number, code, hasConsented: true as const };
    const answer = await opening.send(whole, (options) => openApplication({ body: whole, ...options }));
    if (!answer) return;
    setAbout(NOBODY);
    setTyped('');
    setSentTo('');
    setCode('');
    onOpened(answer);
  };

  return (
    <>
      <p>
        <Text id="officeWhat" />
      </p>
      <AboutFields
        about={about}
        onChange={(next) => {
          setAbout(next);
          if (!codeMistake) forget();
        }}
      >
        <Field
          kind="phone"
          label={<Text id="hisNumber" />}
          example="0933 000 000"
          value={typed}
          onChange={(value) => {
            setTyped(value.slice(0, 24));
            forget();
          }}
          error={numberMistake}
        />
      </AboutFields>
      {isSent && (
        <>
          <Field
            kind="phone"
            label={<Text id="hisCode" />}
            value={code}
            onChange={(value) => {
              setCode(digitsOf(value, 6));
              forget();
            }}
            error={codeMistake}
            offline={undefined}
          />
          {!codeMistake && code === '' && (
            <p className="quiet small" role="status">
              <Text id="codeSent" />
            </p>
          )}
          <Check isOn={hasConsented} onChange={setConsented}>
            <Text id="hisConsent" />
          </Check>
        </>
      )}
      {failure && !numberMistake && !codeMistake && <Notice kind="error">{failureText(failure)}</Notice>}
      {isSent ? (
        <>
          <Button
            busy={opening.isBusy}
            offline={!online}
            missing={
              !namesIn(about.name) && about.name.trim() ? (
                <Text id="needsWholeName" />
              ) : !body ? (
                <Text id="needsNameAndCar" />
              ) : code.length < 6 ? (
                <Text id="needsHisCode" />
              ) : hasConsented ? undefined : (
                <Text id="needsConsent" />
              )
            }
            onPress={open}
          >
            <Text id="openIt" />
          </Button>
          <Button kind="quiet" busy={asking.isBusy} offline={!online} onPress={askForCode}>
            <Text id="newCode" />
          </Button>
        </>
      ) : (
        <Button
          busy={asking.isBusy}
          offline={!online}
          missing={
            about.name.trim() && !namesIn(about.name) ? (
              <Text id="needsWholeName" />
            ) : body && digitsOf(typed, 20).length >= 6 ? undefined : (
              <Text id="needsAll" />
            )
          }
          onPress={askForCode}
        >
          <Text id="sendCode" />
        </Button>
      )}
    </>
  );
}
