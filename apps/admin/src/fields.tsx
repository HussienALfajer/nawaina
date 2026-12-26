import { shake } from '@nawaina/web';
import { type ReactNode, useId, useRef, useState } from 'react';
import { Text } from './texts.ts';

const CODE_LENGTH = 6;
/** What an Arabic keyboard types: ٠ to ٩ and ۰ to ۹. */
const latin = (typed: string) =>
  typed.replace(/[٠-٩۰-۹]/g, (digit) => String((digit.codePointAt(0) ?? 0) % 16));
export const digitsOf = (typed: string, most: number): string =>
  latin(typed).replace(/\D/g, '').slice(0, most);

type Input = {
  label: ReactNode;
  value: string;
  onChange: (value: string) => void;
  isWrong: boolean;
  below?: ReactNode;
};

/** A field whose content is written from left to right, whatever stands around it. */
export function LatinField({
  label,
  value,
  onChange,
  isWrong,
  below,
  end,
  ...input
}: Input & {
  end?: ReactNode;
  type?: 'email' | 'password' | 'text';
  autoComplete: string;
  inputMode?: 'numeric';
  'data-code'?: boolean;
}) {
  const id = useId();
  const field = useRef<HTMLInputElement>(null);
  return (
    <div className="field" data-wrong={isWrong}>
      <label htmlFor={id}>{label}</label>
      {/* biome-ignore lint/a11y/noStaticElementInteractions lint/a11y/useKeyWithClickEvents: a larger place for the finger; the keyboard reaches the field itself */}
      <div className="field-frame" onClick={() => field.current?.focus()}>
        <span className="field-line">
          <input
            {...input}
            ref={field}
            id={id}
            dir="ltr"
            autoCapitalize="none"
            spellCheck={false}
            value={value}
            onChange={(event) => onChange(event.target.value)}
            aria-invalid={isWrong}
            aria-describedby={below ? `${id}-below` : undefined}
          />
        </span>
        {end}
      </div>
      {below && <p id={`${id}-below`}>{below}</p>}
    </div>
  );
}

export function PasswordField({ isNew = false, ...field }: Omit<Input, 'label'> & { isNew?: boolean }) {
  const [isShown, setShown] = useState(false);
  return (
    <LatinField
      {...field}
      label={<Text id="password" />}
      type={isShown ? 'text' : 'password'}
      autoComplete={isNew ? 'new-password' : 'current-password'}
      end={
        <button type="button" className="show" onClick={() => setShown(!isShown)}>
          <Text id={isShown ? 'hide' : 'show'} />
        </button>
      }
    />
  );
}

export const isWholeCode = (code: string): boolean => code.length === CODE_LENGTH;

/** Six boxes that show one field, so that a phone can fill it in and a screen reader reads one number. */
export function CodeField({ value, onChange, isWrong }: Omit<Input, 'label' | 'below'>) {
  const id = useId();
  return (
    <div className="field" data-wrong={isWrong}>
      <label htmlFor={id}>
        <Text id="code" />
      </label>
      <div className="code-boxes" dir="ltr">
        <input
          id={id}
          data-code
          inputMode="numeric"
          autoComplete="one-time-code"
          value={value}
          onChange={(event) => onChange(digitsOf(event.target.value, CODE_LENGTH))}
          aria-invalid={isWrong}
          aria-describedby={`${id}-below`}
        />
        {Array.from({ length: CODE_LENGTH }, (_, at) => (
          <span key={at} aria-hidden="true" data-next={at === Math.min(value.length, CODE_LENGTH - 1)}>
            {value[at]}
          </span>
        ))}
      </div>
      <p id={`${id}-below`}>
        <Text id="codeChanges" />
      </p>
    </div>
  );
}

/** After a refusal the code is empty, and a new one is what has to be typed next. */
export function askAgain(form: HTMLFormElement | null): void {
  shake(form);
  form?.querySelector<HTMLInputElement>('[data-code]')?.focus();
}

/** Enter in a field does what the button does. The button itself says what is missing. */
export const onEnter = (act: () => void) => (event: React.KeyboardEvent<HTMLFormElement>) => {
  if (event.key !== 'Enter' || !(event.target instanceof HTMLInputElement)) return;
  event.preventDefault();
  act();
};
