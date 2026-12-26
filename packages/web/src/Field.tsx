import { type ReactNode, useId, useRef } from 'react';
import { Icon, type IconName } from './Icon.tsx';
import { Noon } from './Noon.tsx';
import { textOf } from './Text.tsx';

type Props = {
  /** Always above the field, also while somebody types. */
  label: ReactNode;
  value: string;
  onChange: (value: string) => void;
  icon?: IconName;
  example?: string;
  /** What is wrong and how to repair it. */
  error?: ReactNode;
  /** What still works without internet. */
  offline?: ReactNode;
  /** What is searched for at the moment. */
  searching?: ReactNode;
  /** A phone number is written from left to right. */
  kind?: 'text' | 'phone';
};

export function Field({
  label,
  value,
  onChange,
  icon,
  example,
  error,
  offline,
  searching,
  kind = 'text',
}: Props) {
  const id = useId();
  const input = useRef<HTMLInputElement>(null);
  const below = error ?? offline ?? searching;
  return (
    <div className="field" data-wrong={Boolean(error)}>
      <label htmlFor={id}>{label}</label>
      {/* biome-ignore lint/a11y/noStaticElementInteractions lint/a11y/useKeyWithClickEvents: a larger place for the finger; the keyboard reaches the field itself */}
      <div className="field-frame" onClick={() => input.current?.focus()}>
        {icon && <Icon name={icon} />}
        <span className="field-line">
          <input
            ref={input}
            id={id}
            value={value}
            aria-placeholder={example}
            autoComplete="off"
            onChange={(event) => onChange(event.target.value)}
            aria-invalid={Boolean(error)}
            aria-describedby={below ? `${id}-below` : undefined}
            {...(kind === 'phone' && { type: 'tel', dir: 'ltr' })}
          />
          {example && !value && (
            <span aria-hidden="true" dir={kind === 'phone' ? 'ltr' : undefined}>
              {example}
            </span>
          )}
        </span>
        {searching ? (
          <span className="circle">
            <Noon />
          </span>
        ) : (
          value && (
            <button type="button" className="clear" aria-label={textOf('clear')} onClick={() => onChange('')}>
              <Icon name="close" />
            </button>
          )
        )}
      </div>
      {/* Always there, because a screen reader announces only what changes inside it. */}
      <p id={`${id}-below`} aria-live="polite">
        {error ? <Icon name="warning" /> : offline ? <Icon name="offline" /> : null}
        {below && <span>{below}</span>}
      </p>
    </div>
  );
}
