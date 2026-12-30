import { type AgentHome, createAgentCode, createAgentSession } from '@nawaina/api-client';
import {
  Button,
  Field,
  failureText,
  hasFailed,
  Notice,
  shake,
  textOf as sharedTextOf,
  timeLeft,
  useOnline,
} from '@nawaina/web';
import { type ReactNode, useEffect, useRef, useState } from 'react';
import { City } from './City.tsx';
import { cleanNumber, digitsOf } from './number.ts';
import { Head, Keys, LeftTries } from './parts.tsx';
import { useSend } from './request.ts';
import { Text, textOf } from './texts.ts';

const CODE_LENGTH = 6;
/** As in the apps. */
const NEW_CODE_AFTER_MS = 20_000;
const nobodyInside = () => {};

type Failed = ReturnType<typeof useSend>['failure'];
const reasonOf = (failure: NonNullable<Failed>): ReactNode => {
  const { code, reason, triesLeft = 0 } = failure.problem ?? {};
  switch (code) {
    case 'not_an_agent':
      return <Text id="notAnAgent" />;
    case 'validation_failed':
      return <Text id="numberWrong" />;
    case 'too_many_messages':
      return <Text id={reason === 'number' ? 'tooManyMessages' : 'noMessagesNow'} />;
    case 'code_wrong':
      return triesLeft > 0 ? (
        <Text id="codeWrong" values={{ left: <LeftTries count={triesLeft} /> }} />
      ) : (
        <Text id="codeDead" />
      );
    case 'too_many_tries':
      return <Text id="codeDead" />;
    case 'code_expired':
      return <Text id="codeOld" />;
    default:
      return failureText(failure);
  }
};

/** Asks for a code, for the first page and for «أرسل رمزًا جديدًا». */
const useCode = () => {
  const sending = useSend(nobodyInside);
  return {
    ...sending,
    ask: (number: string) =>
      sending.send({ number }, (options) => createAgentCode({ body: { number }, ...options })),
  };
};

export function PhonePage({ start, onSent }: { start: string; onSent: (typed: string) => void }) {
  const [typed, setTyped] = useState(start);
  const online = useOnline();
  const { ask, isBusy, failure, forgetFailure } = useCode();
  const number = cleanNumber(typed);
  const send = async () => {
    if (!number || !online) return;
    const answer = await ask(number);
    if (answer && !hasFailed(answer)) onSent(typed);
  };
  return (
    <div className="sign-in">
      <City />
      <form
        className="paper"
        noValidate
        onSubmit={(event) => {
          event.preventDefault();
          void send();
        }}
      >
        <div>
          <h1>
            <Text id="phoneTitle" />
          </h1>
          <p className="quiet">
            <Text id="phoneWhat" />
          </p>
        </div>
        <Field
          kind="phone"
          label={<Text id="phone" />}
          example="0944 000 123"
          value={typed}
          onChange={(value) => {
            forgetFailure();
            setTyped(value);
          }}
          error={failure?.problem && reasonOf(failure)}
        />
        {failure && !failure.problem && <Notice kind="error">{reasonOf(failure)}</Notice>}
        <div className="fill" />
        <Button
          busy={isBusy}
          offline={!online}
          missing={number ? undefined : <Text id={digitsOf(typed) ? 'needsWholeNumber' : 'needsNumber'} />}
          onPress={send}
        >
          <Text id="sendCode" />
        </Button>
      </form>
    </div>
  );
}

/** Another message, once the first one had time to arrive. */
function NewCode({ typed, onFailed }: { typed: string; onFailed: (failure: Failed) => void }) {
  const [until, setUntil] = useState(() => Date.now() + NEW_CODE_AFTER_MS);
  const [now, setNow] = useState(Date.now);
  const { ask, isBusy } = useCode();
  const online = useOnline();
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 1_000);
    return () => clearInterval(timer);
  }, []);
  const left = until - now;
  if (left > 0) {
    return (
      <p className="quiet">
        <Text id="newCodeAfter" values={{ time: timeLeft(left) }} />
      </p>
    );
  }
  return (
    <Button
      kind="quiet"
      busy={isBusy}
      offline={!online}
      onPress={async () => {
        const answer = await ask(cleanNumber(typed) ?? '');
        if (!answer) return;
        onFailed(hasFailed(answer) ? answer : undefined);
        if (!hasFailed(answer)) setUntil(Date.now() + NEW_CODE_AFTER_MS);
      }}
    >
      <Text id="newCode" />
    </Button>
  );
}

type CodeProps = { typed: string; onBack: () => void; onIn: (home: AgentHome) => void };
export function CodePage({ typed, onBack, onIn }: CodeProps) {
  const [code, setCode] = useState('');
  const [failure, setFailure] = useState<Failed>();
  const [isRight, setRight] = useState(false);
  const online = useOnline();
  const boxes = useRef<HTMLDivElement>(null);
  const { send, isBusy } = useSend(nobodyInside);

  const enter = async (whole: string) => {
    const body = { number: cleanNumber(typed) ?? '', code: whole };
    const answer = await send(body, (options) => createAgentSession({ body, ...options }));
    if (!answer) return;
    if (!hasFailed(answer)) {
      setRight(true);
      return onIn(answer);
    }
    setFailure(answer);
    // Without an answer the digits are still right, perhaps.
    if (!answer.problem) return;
    shake(boxes.current);
    setCode('');
  };
  const type = (value: string) => {
    if (isBusy || isRight) return;
    const digits = digitsOf(value).replace('+', '').slice(0, CODE_LENGTH);
    setFailure(undefined);
    setCode(digits);
    if (digits.length === CODE_LENGTH && digits !== code) void enter(digits);
  };
  // The code that did not reach us is sent again when the network is back.
  // biome-ignore lint/correctness/useExhaustiveDependencies: only the network decides when
  useEffect(() => {
    if (online && code.length === CODE_LENGTH && !isBusy && !isRight) void enter(code);
  }, [online]);

  return (
    <>
      <Head title={<Text id="codeTitle" />} onBack={onBack} />
      <main className="contents">
        <p className="quiet">
          <Text id="codeSentTo" values={{ number: <bdi dir="ltr">{typed.trim()}</bdi> }} />
        </p>
        <div
          className="boxes"
          dir="ltr"
          ref={boxes}
          data-wrong={Boolean(failure?.problem)}
          data-right={isRight}
        >
          <input
            // biome-ignore lint/a11y/noAutofocus: the page has only this field
            autoFocus
            aria-label={textOf('code')}
            aria-invalid={Boolean(failure?.problem)}
            inputMode="none"
            autoComplete="one-time-code"
            value={code}
            onChange={(event) => type(event.target.value)}
          />
          {Array.from({ length: CODE_LENGTH }, (_, at) => (
            <span key={at} aria-hidden="true" data-next={at === code.length}>
              {code[at] && <b>{code[at]}</b>}
            </span>
          ))}
        </div>
        {failure && (
          <Notice
            kind="error"
            {...(!failure.problem &&
              code.length === CODE_LENGTH && {
                action: { text: sharedTextOf('retry'), onPress: () => void enter(code) },
              })}
          >
            {reasonOf(failure)}
          </Notice>
        )}
        {isBusy || isRight ? (
          <p className="quiet" role="status">
            <Text id="checkingCode" />
          </p>
        ) : (
          <NewCode typed={typed} onFailed={setFailure} />
        )}
        <div className="fill" />
        <Keys onPress={(change) => type(change(code))} />
      </main>
    </>
  );
}
