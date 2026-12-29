import { createStaffSession, type StaffPerson } from '@nawaina/api-client';
import { Button, Notice, syrianTime, useOnline } from '@nawaina/web';
import { type ReactNode, useEffect, useRef, useState } from 'react';
import { Entrance } from './Entrance.tsx';
import { askAgain, CodeField, isWholeCode, LatinField, onEnter, PasswordField } from './fields.tsx';
import { ask, type Failure, failureText, hasFailed } from './request.tsx';
import { Text } from './texts.ts';
import { digitsOf } from './typed.ts';
import { useBusy, useIntention } from './use-intention.ts';

const PAPER_CODE_LENGTH = 10;

export const triesLeft = (count: number): ReactNode => (
  <Text id={count === 1 ? 'leftOne' : count === 2 ? 'leftTwo' : 'leftFew'} values={{ count }} />
);

const reasonOf = (failure: Failure): ReactNode => {
  const { code, triesLeft: left, waitsUntil } = failure.problem ?? {};
  if (code === 'code_wrong') return <Text id="wrong" values={{ left: triesLeft(left ?? 0) }} />;
  if (code === 'too_many_tries' && waitsUntil) {
    return <Text id="wait" values={{ time: syrianTime(new Date(waitsUntil)) }} titled />;
  }
  return failureText(failure);
};

type Props = {
  /** The person was inside until now, and did not leave by themselves. */
  hasEnded: boolean;
  onIn: (person: StaffPerson) => void;
};

export function SignIn({ hasEnded, onIn }: Props) {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [code, setCode] = useState('');
  const [byPaper, setByPaper] = useState(false);
  const [isLost, setLost] = useState(false);
  const { isBusy, begin, end } = useBusy();
  const [failure, setFailure] = useState<Failure>();
  const online = useOnline();
  const intention = useIntention();
  const form = useRef<HTMLFormElement>(null);

  const isWrong = failure?.problem?.code === 'code_wrong';
  useEffect(() => {
    if (isWrong && failure) askAgain(form.current);
  }, [failure, isWrong]);

  /** What was wrong is not red any more once somebody repairs it. */
  const typing = (set: (value: string) => void) => (value: string) => {
    setFailure(undefined);
    set(value);
  };
  const hasCode = byPaper ? code.length === PAPER_CODE_LENGTH : isWholeCode(code);
  const missing = !email.trim() ? (
    <Text id="needsEmail" />
  ) : !password ? (
    <Text id="needsPassword" />
  ) : !hasCode ? (
    <Text id={byPaper ? 'needsPaperCode' : 'needsCode'} />
  ) : undefined;

  const enter = async () => {
    if (missing || !online || !begin()) return;
    setFailure(undefined);
    const body = { email, password, code };
    const headers = { 'Idempotency-Key': intention.keyFor(body) };
    const answer = await ask((signal) => createStaffSession({ body, headers, signal }));
    if (!hasFailed(answer)) return onIn(answer);
    end();
    setFailure(answer);
    if (answer.problem && !(Number(answer.problem.status) >= 500)) {
      intention.answered();
      setCode('');
    }
  };

  return (
    <Entrance>
      <form ref={form} onKeyDown={onEnter(enter)} onSubmit={(event) => event.preventDefault()} noValidate>
        <div>
          <h1>
            <Text id="signIn" />
          </h1>
          <p className="quiet">
            <Text id="ownAccount" />
          </p>
        </div>
        {failure ? (
          <Notice kind="error">{reasonOf(failure)}</Notice>
        ) : (
          hasEnded && (
            <Notice kind="information">
              <Text id="ended" />
            </Notice>
          )
        )}
        <LatinField
          label={<Text id="email" />}
          type="email"
          autoComplete="username"
          value={email}
          onChange={typing(setEmail)}
          isWrong={isWrong}
        />
        <PasswordField value={password} onChange={typing(setPassword)} isWrong={isWrong} />
        {byPaper ? (
          <LatinField
            label={<Text id="paperCode" />}
            inputMode="numeric"
            data-code
            autoComplete="off"
            value={code.replace(/(.{5})(?=.)/, '$1 ')}
            onChange={(typed) => typing(setCode)(digitsOf(typed, PAPER_CODE_LENGTH))}
            isWrong={isWrong}
            below={<Text id="paperCodeWhat" />}
          />
        ) : (
          <CodeField value={code} onChange={typing(setCode)} isWrong={isWrong} />
        )}
        <Button busy={isBusy} offline={!online} missing={missing} onPress={enter}>
          <Text id="enter" />
        </Button>
        <Button kind="quiet" onPress={() => setLost(!isLost)}>
          <Text id="lost" />
        </Button>
        {isLost && (
          <Notice
            kind="information"
            action={{
              text: <Text id={byPaper ? 'withPhone' : 'withPaper'} />,
              onPress: () => {
                setByPaper(!byPaper);
                typing(setCode)('');
              },
            }}
          >
            <Text id="lostWhat" />
          </Notice>
        )}
      </form>
    </Entrance>
  );
}
