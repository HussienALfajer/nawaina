import {
  addShift,
  changeShift,
  type DutyShift,
  type DutyWeek,
  type NewShift,
  type Problem,
  readDuty,
  removeShift,
  type StaffPerson,
} from '@nawaina/api-client';
import { Button, Icon, Notice, Sheet, textOf as sharedTextOf, useOnline, weekday } from '@nawaina/web';
import { type ReactNode, useCallback, useId, useState } from 'react';
import { Chips, LoadingCards, NotOpened } from './parts.tsx';
import { Beginning } from './Question.tsx';
import { failureText } from './request.tsx';
import { counted } from './rides.tsx';
import { Text, textOf } from './texts.ts';
import { useLastAnswer } from './use-last-answer.ts';
import { useSend } from './use-send.ts';

/** The week of Syria begins on Saturday. */
const DAYS = [6, 0, 1, 2, 3, 4, 5];
const HOURS = Array.from({ length: 24 }, (_, hour) => hour);
const DAY = 24;
const clock = (hour: number) => `${String(hour % DAY).padStart(2, '0')}:00`;
export const hourOf = (hour: number) => (hour === DAY ? sharedTextOf('midnight') : clock(hour));

type Piece = { from: number; to: number; shift: DutyShift };
/** What stands on this day, with the morning of a shift that began the evening before. */
function piecesOf(day: number, shifts: DutyShift[]): Piece[] {
  return shifts
    .flatMap((shift): Piece[] => {
      const isOverNight = shift.to <= shift.from;
      const pieces: Piece[] = [];
      if (shift.weekday === day) pieces.push({ from: shift.from, to: isOverNight ? DAY : shift.to, shift });
      if (isOverNight && shift.to > 0 && (shift.weekday + 1) % 7 === day)
        pieces.push({ from: 0, to: shift.to, shift });
      return pieces;
    })
    .sort((one, other) => one.from - other.from);
}
function gapsOf(pieces: Piece[]): { from: number; to: number }[] {
  const gaps: { from: number; to: number }[] = [];
  let reached = 0;
  for (const { from, to, shift } of pieces) {
    if (!shift.counts) continue;
    if (from > reached) gaps.push({ from: reached, to: from });
    reached = Math.max(reached, to);
  }
  if (reached < DAY) gaps.push({ from: reached, to: DAY });
  return gaps;
}
/** Two people at the same hour stand below each other. */
function lanesOf(pieces: Piece[]): (Piece & { lane: number })[] {
  const ends: number[] = [];
  return pieces.map((piece) => {
    const free = ends.findIndex((end) => end <= piece.from);
    const lane = free < 0 ? ends.length : free;
    ends[lane] = piece.to;
    return { ...piece, lane };
  });
}

type Edited = { id?: string; staffId?: string | undefined; weekday: number; from: number; to: number };
type Props = {
  person: StaffPerson;
  onEnded: () => void;
  onChanged: () => Promise<void>;
  say: (words: ReactNode) => void;
};

/** Who answers an alarm, a week at a glance. An hour without anybody is said out loud. */
export function Duty({ person, onEnded, onChanged, say }: Props) {
  const send = useCallback((signal: AbortSignal) => readDuty({ signal }), []);
  const { data, failure, again } = useLastAnswer<DutyWeek>(send, onEnded);
  const [edited, setEdited] = useState<Edited>();
  const id = useId();
  const mayChange = person.permissions.includes('changeSettings');
  if (!data) return failure ? <NotOpened failure={failure} onRetry={again} /> : <LoadingCards />;
  const { shifts, emptyHours, now, people } = data;
  const done = async (words: ReactNode) => {
    await Promise.all([again(), onChanged()]);
    setEdited(undefined);
    say(words);
  };
  return (
    <section className="ride-section" aria-labelledby={id}>
      <div className="card-head">
        <h2 id={id}>
          <Text id="whoAnswers" />
        </h2>
        {mayChange ? (
          <button
            type="button"
            className="small-button with-icon"
            onClick={() => setEdited({ weekday: now.weekday, from: 8, to: 16 })}
          >
            <Icon name="plus" />
            <Text id="addShift" />
          </button>
        ) : (
          <span className="quiet">
            <Text id="ownerChangesIt" />
          </span>
        )}
      </div>
      {emptyHours > 0 && (
        <Notice kind="warning">
          <Text id="emptyHours" values={{ hours: counted('hour', emptyHours) }} />
        </Notice>
      )}
      <div className="card roomy week">
        <div className="week-hours" aria-hidden="true">
          <span />
          <div>
            {[0, 8, 16].map((hour) => (
              <span key={hour}>{clock(hour)}</span>
            ))}
          </div>
        </div>
        {DAYS.map((day) => {
          const pieces = lanesOf(piecesOf(day, shifts));
          const lanes = Math.max(1, ...pieces.map(({ lane }) => lane + 1));
          return (
            <section key={day} className="week-day" data-now={day === now.weekday} aria-label={weekday(day)}>
              <b>{weekday(day)}</b>
              <div style={{ '--lanes': lanes } as React.CSSProperties}>
                {gapsOf(pieces).map(({ from, to }) => (
                  <button
                    key={`gap ${from}`}
                    type="button"
                    className="week-gap"
                    style={{ '--from': from, '--hours': to - from } as React.CSSProperties}
                    disabled={!mayChange}
                    aria-label={textOf('gapOf', { day: weekday(day), from: clock(from), to: hourOf(to) })}
                    onClick={() => setEdited({ weekday: day, from, to })}
                  >
                    {to - from > 2 && <Text id="nobody" />}
                  </button>
                ))}
                {pieces.map(({ from, to, lane, shift }) => (
                  <button
                    key={`${shift.id} ${from}`}
                    type="button"
                    className="week-shift"
                    data-counts={shift.counts}
                    style={{ '--from': from, '--hours': to - from, '--lane': lane } as React.CSSProperties}
                    disabled={!mayChange}
                    aria-label={textOf(shift.counts ? 'shiftOf' : 'shiftOfNobody', {
                      ...{ name: shift.name, day: weekday(day), from: clock(from), to: hourOf(to) },
                    })}
                    onClick={() => setEdited(shift)}
                  >
                    <b>{shift.name}</b>
                    <small>
                      <Text id="fromTo" values={{ from: clock(from), to: hourOf(to) }} />
                    </small>
                    <small className="week-short" dir="ltr">
                      {from}–{to}
                    </small>
                  </button>
                ))}
                {day === now.weekday && (
                  <span
                    className="week-now"
                    aria-hidden="true"
                    style={{ '--from': now.hour } as React.CSSProperties}
                  >
                    <Text id="now" />
                  </span>
                )}
              </div>
              {/* A phone has no room for the hours in the blocks. A screen reader hears them there. */}
              <p className="week-words" aria-hidden="true">
                {pieces.map(({ from, to, shift }) => (
                  <span key={`${shift.id} ${from}`}>
                    <b>{shift.name}</b> <Text id="fromTo" values={{ from: clock(from), to: hourOf(to) }} />
                  </span>
                ))}
              </p>
            </section>
          );
        })}
      </div>
      <Sheet
        isOpen={edited !== undefined}
        title={<Text id={edited?.id ? 'changeShift' : 'newShift'} />}
        onClose={() => setEdited(undefined)}
      >
        {edited && <ShiftForm first={edited} {...{ people, onEnded, onDone: done }} />}
      </Sheet>
    </section>
  );
}

type FormProps = {
  first: Edited;
  people: DutyWeek['people'];
  onEnded: () => void;
  onDone: (words: ReactNode) => Promise<void>;
};
const isTaken = ({ code }: Partial<Problem>) => code === 'duty_taken';

function ShiftForm({ first, people, onEnded, onDone }: FormProps) {
  const [shift, setShift] = useState(first);
  const [taken, setTaken] = useState('');
  const { send, isBusy, failure, forgetFailure } = useSend(onEnded, (problem) => {
    if (isTaken(problem)) setTaken(JSON.stringify(shift));
    return isTaken(problem);
  });
  const online = useOnline();
  const id = useId();
  const { staffId, from, to } = shift;
  const change = (next: Partial<Edited>) => {
    setShift({ ...shift, ...next });
    forgetFailure();
  };
  const name = people.find((one) => one.id === staffId)?.name ?? '';
  const save = async () => {
    if (!staffId) return;
    const body: NewShift = { staffId, weekday: shift.weekday, from, to };
    const { id: old } = first;
    const saved = await send({ old, body }, (options) =>
      old ? changeShift({ path: { id: old }, body, ...options }) : addShift({ body, ...options }),
    );
    if (saved) await onDone(<Text id="dutyChanged" />);
  };
  const remove = async () => {
    const { id: old } = first;
    if (!old) return;
    const gone = await send({ remove: old }, (options) => removeShift({ path: { id: old }, ...options }));
    if (gone) await onDone(<Text id="shiftRemoved" />);
  };
  const missing = !staffId ? (
    <Text id="chooseWho" />
  ) : from === to ? (
    <Text id="chooseTheEnd" />
  ) : taken === JSON.stringify(shift) ? (
    <Text id="onDutyThen" values={{ name }} />
  ) : undefined;
  return (
    <>
      <Beginning />
      <div className="text-line">
        <b>
          <Text id="whoServes" />
        </b>
        <Chips
          label={textOf('whoServes')}
          choices={people.map((one) => ({ value: one.id, words: one.name }))}
          chosen={staffId}
          onChoose={(value) => change({ staffId: value })}
        />
      </div>
      <div className="fields-in-line shift-fields">
        <div>
          <label htmlFor={`${id}-day`}>
            <Text id="onWhichDay" />
          </label>
          <select
            id={`${id}-day`}
            value={shift.weekday}
            onChange={(event) => change({ weekday: Number(event.target.value) })}
          >
            {DAYS.map((day) => (
              <option key={day} value={day}>
                {weekday(day)}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label htmlFor={`${id}-from`}>
            <Text id="shiftFrom" />
          </label>
          <select
            id={`${id}-from`}
            value={from}
            onChange={(event) => change({ from: Number(event.target.value) })}
          >
            {HOURS.map((hour) => (
              <option key={hour} value={hour}>
                {clock(hour)}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label htmlFor={`${id}-to`}>
            <Text id="shiftTo" />
          </label>
          <select id={`${id}-to`} value={to} onChange={(event) => change({ to: Number(event.target.value) })}>
            {HOURS.map((hour) => (
              <option key={hour} value={hour + 1}>
                {hourOf(hour + 1)}
              </option>
            ))}
          </select>
        </div>
      </div>
      {to < from && (
        <Notice kind="information">
          <Text id="endsInTheMorning" values={{ day: weekday((shift.weekday + 1) % 7), hour: hourOf(to) }} />
        </Notice>
      )}
      {failure && <Notice kind="error">{failureText(failure)}</Notice>}
      <Button busy={isBusy} offline={!online} missing={missing} onPress={save}>
        <Text id="save" />
      </Button>
      {first.id && (
        <Button kind="danger" busy={isBusy} offline={!online} onPress={remove}>
          <Text id="removeShift" />
        </Button>
      )}
    </>
  );
}
