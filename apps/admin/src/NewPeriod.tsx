import { Button, Notice } from '@nawaina/web';
import { type ReactNode, useId, useState } from 'react';
import { clockOf, DAY, type DraftPeriod, minuteOf, overlapsOnItsDate } from './prices-draft.ts';
import { Text, textOf } from './texts.ts';

type Added = Omit<DraftPeriod, 'rates'>;
type Props = { draft: DraftPeriod[]; onAdd: (added: Added) => void };

const HOURS = Array.from({ length: 49 }, (_, half) => half * 30);

/** One more time of the day, or one evening, with prices of its own. */
export function NewPeriod({ draft, onAdd }: Props) {
  const [name, setName] = useState('');
  const [isDaily, setDaily] = useState(true);
  const [date, setDate] = useState('');
  const [from, setFrom] = useState('16:00');
  const [to, setTo] = useState('24:00');
  const id = useId();
  const added: Added = {
    name: name.trim(),
    date: isDaily ? null : date,
    fromMinute: minuteOf(from),
    toMinute: minuteOf(to),
  };
  const isBackwards = !isDaily && added.fromMinute >= added.toMinute;
  const overlaps = !isDaily && !isBackwards && overlapsOnItsDate(draft, added as DraftPeriod);
  const missing: ReactNode = !added.name ? (
    <Text id="needsPeriodName" />
  ) : !isDaily && !date ? (
    <Text id="needsDate" />
  ) : added.fromMinute % DAY === added.toMinute % DAY && isDaily ? (
    <Text id="needsHours" />
  ) : undefined;
  const hours = (label: 'fromHour' | 'toHour', value: string, onChange: (value: string) => void) => (
    <div>
      <label htmlFor={`${id}-${label}`}>
        <Text id={label} />
      </label>
      <select
        id={`${id}-${label}`}
        dir="ltr"
        value={value}
        onChange={(event) => onChange(event.target.value)}
      >
        {HOURS.filter((minute) => (label === 'fromHour' ? minute < DAY : minute > 0)).map((minute) => (
          <option key={minute}>{clockOf(minute)}</option>
        ))}
      </select>
    </div>
  );
  return (
    <section className="card roomy" aria-label={textOf('newPeriodTitle')}>
      <h2>
        <Text id="newPeriodTitle" />
      </h2>
      <fieldset className="chips" aria-label={textOf('repeats')}>
        <button type="button" aria-pressed={isDaily} onClick={() => setDaily(true)}>
          <Text id="everyDay" />
        </button>
        <button type="button" aria-pressed={!isDaily} onClick={() => setDaily(false)}>
          <Text id="oneDay" />
        </button>
      </fieldset>
      <div className="fields-in-line">
        <label>
          <Text id="periodName" />
          <input
            value={name}
            maxLength={40}
            autoComplete="off"
            onChange={(event) => setName(event.target.value)}
          />
        </label>
        {!isDaily && (
          <label>
            <Text id="date" />
            <input type="date" value={date} onChange={(event) => setDate(event.target.value)} />
          </label>
        )}
        {hours('fromHour', from, setFrom)}
        {hours('toHour', to, setTo)}
      </div>
      {(isBackwards || overlaps) && (
        <Notice kind="error">
          <Text id={overlaps ? 'periodsOverlap' : 'periodBackwards'} />
        </Notice>
      )}
      <p className="quiet">
        <Text id={isDaily ? 'newPeriodDaily' : 'newPeriodOnce'} />
      </p>
      <Button missing={missing} onPress={() => !isBackwards && !overlaps && onAdd(added)}>
        <Text id="addPeriod" />
      </Button>
    </section>
  );
}
