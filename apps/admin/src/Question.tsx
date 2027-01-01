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
  /** What has to be read last, right above the button. */
  last?: ReactNode;
  go: TextId;
  isDanger?: boolean;
  /** Whose words the own reason is, and how long it may be. */
  own?: TextId;
  most?: number;
  /** What a refusal means here, when the usual words say too little. */
  explain?: (failure: Failure) => ReactNode;
  missing?: ReactNode;
  /** What is said while no words are there. */
  missingWords?: TextId;
  isBusy: boolean;
  failure: Failure | undefined;
  onGo: (reason: string) => void;
};

/** One question in a sheet, with what it needs for an answer. */
export function Question(props: Props) {
  const { text, reasons, named = [], children, last, go, isDanger = false, isBusy, failure, onGo } = props;
  const {
    missing,
    own = 'ownWords',
    most,
    explain = failureText,
    missingWords = 'needsReasonOrWords',
  } = props;
  const [reason, setReason] = useState('');
  const online = useOnline();
  return (
    <>
      <Beginning />
      <p>{text}</p>
      {children}
      {reasons && (
        <Reasons
          choices={[...named, ...reasons.map((one) => textOf(one))]}
          own={own}
          most={most}
          reason={reason}
          onChange={setReason}
        />
      )}
      {last}
      {failure && <Notice kind="error">{explain(failure)}</Notice>}
      <Button
        kind={isDanger ? 'danger' : 'main'}
        busy={isBusy}
        offline={!online}
        missing={reasons && !isReason(reason) ? <Text id={missingWords} /> : missing}
        onPress={() => onGo(reason.trim())}
      >
        <Text id={go} />
      </Button>
    </>
  );
}

export const isReason = (words: string) => words.trim().length >= 4;
type ReasonsProps = {
  choices: string[];
  /** Whose words they are, and who reads them. */
  own: TextId;
  most?: number | undefined;
  reason: string;
  onChange: (reason: string) => void;
};
/** One of a few reasons, or another one in own words. */
export function Reasons({ choices, own, most = LONGEST_REASON, reason, onChange }: ReasonsProps) {
  const id = useId();
  return (
    <>
      <Chips
        label={textOf('reason')}
        choices={choices.map((words) => ({ value: words, words }))}
        chosen={reason}
        onChoose={onChange}
      />
      <div className="text-line">
        <label htmlFor={id}>
          <Text id={own} />
        </label>
        <textarea
          id={id}
          rows={3}
          value={reason}
          onChange={(event) => onChange(event.target.value.replace(/\n/g, ' ').slice(0, most))}
        />
      </div>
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
