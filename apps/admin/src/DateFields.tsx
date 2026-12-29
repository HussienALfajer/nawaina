import { type ReactNode, useId, useRef, useState } from 'react';
import { type TextId, textOf } from './texts.ts';
import { digitsOf } from './typed.ts';

const PARTS = [
  { label: 'dayLabel', most: 2 },
  { label: 'monthLabel', most: 2 },
  { label: 'yearLabel', most: 4 },
] as const satisfies { label: TextId; most: number }[];

/** `2028-05-20`, or nothing for a day that does not exist. */
function dateOf([day = '', month = '', year = '']: string[]): string {
  if (year.length !== 4) return '';
  const date = `${year}-${month.padStart(2, '0')}-${day.padStart(2, '0')}`;
  const moment = new Date(`${date}T00:00:00Z`);
  return !Number.isNaN(moment.getTime()) && moment.toISOString().startsWith(date) ? date : '';
}

type Props = {
  label: ReactNode;
  /** What stands there at the start. */
  first?: string | null;
  onChange: (date: string) => void;
  isWrong: boolean;
};
/** Day, month and year in the order in which a paper prints them. The browser's own field has another one. */
export function DateFields({ label, first, onChange, isWrong }: Props) {
  const [typed, setTyped] = useState(() => (first ? first.split('-').reverse() : ['', '', '']));
  const line = useRef<HTMLDivElement>(null);
  const id = useId();
  const type = (at: number, value: string) => {
    const digits = digitsOf(value, PARTS[at]?.most ?? 4);
    const next = typed.map((old, place) => (place === at ? digits : old));
    setTyped(next);
    onChange(dateOf(next));
    if (at < 2 && digits.length === 2) line.current?.querySelectorAll('input')[at + 1]?.focus();
  };
  return (
    <fieldset className="date-line" aria-labelledby={id}>
      <span id={id}>{label}</span>
      <div ref={line}>
        {PARTS.map(({ label: part }, at) => (
          <input
            key={part}
            inputMode="numeric"
            autoComplete="off"
            aria-label={textOf(part)}
            aria-invalid={isWrong}
            placeholder={textOf(part)}
            value={typed[at]}
            onChange={(event) => type(at, event.target.value)}
          />
        ))}
      </div>
    </fieldset>
  );
}
