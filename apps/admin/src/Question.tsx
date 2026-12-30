import { Button, Notice, useOnline } from '@nawaina/web';
import { type ReactNode, useEffect, useId, useRef, useState } from 'react';
import { Chips } from './parts.tsx';
import { type Failure, failureText } from './request.tsx';
import { Text, type TextId, textOf } from './texts.ts';

const LONGEST_REASON = 300;

type Props = {
  text: ReactNode;
  /** Then a reason is asked for: one of these, or in own words. */
  reasons?: TextId[];
  /** Before them, reasons that already stand in words. */
  named?: string[];
  children?: ReactNode;
  go: TextId;
  isDanger?: boolean;
  missing?: ReactNode;
  isBusy: boolean;
  failure: Failure | undefined;
  onGo: (reason: string) => void;
};

/** One question in a sheet, with what it needs for an answer. */
export function Question(props: Props) {
  const { text, reasons, named = [], children, go, isDanger = false, missing, isBusy, failure, onGo } = props;
  const [reason, setReason] = useState('');
  const online = useOnline();
  const id = useId();
  return (
    <>
      <Beginning />
      <p>{text}</p>
      {children}
      {reasons && (
        <>
          <Chips
            label={textOf('reason')}
            choices={[...named, ...reasons.map((one) => textOf(one))].map((words) => ({
              value: words,
              words,
            }))}
            chosen={reason}
            onChoose={setReason}
          />
          <div className="text-line">
            <label htmlFor={id}>
              <Text id="ownWords" />
            </label>
            <textarea
              id={id}
              rows={3}
              value={reason}
              onChange={(event) => setReason(event.target.value.replace(/\n/g, ' ').slice(0, LONGEST_REASON))}
            />
          </div>
        </>
      )}
      {failure && <Notice kind="error">{failureText(failure)}</Notice>}
      <Button
        kind={isDanger ? 'danger' : 'main'}
        busy={isBusy}
        offline={!online}
        missing={reasons && reason.trim().length < 4 ? <Text id="needsReasonOrWords" /> : missing}
        onPress={() => onGo(reason.trim())}
      >
        <Text id={go} />
      </Button>
    </>
  );
}

/** Where the keyboard goes on when one sheet takes the place of another without closing. */
export function Beginning() {
  const start = useRef<HTMLSpanElement>(null);
  useEffect(() => {
    // Of a sheet that just opened, the browser has chosen already.
    if (document.activeElement === document.body) start.current?.focus();
  }, []);
  return <span ref={start} tabIndex={-1} className="only-heard" />;
}
