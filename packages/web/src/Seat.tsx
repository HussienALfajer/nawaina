import type { ReactNode } from 'react';
import { Bones } from './Bone.tsx';
import { Icon, PassengerMark } from './Icon.tsx';
import { Notice } from './Notice.tsx';
import type { SeatLook } from './seat-look.ts';
import { Text, type TextId, textOf } from './Text.tsx';

const NAMES: Record<SeatLook, TextId> = {
  free: 'seatFree',
  chosen: 'seatChosen',
  man: 'seatMan',
  woman: 'seatWoman',
  held: 'seatHeld',
  unsold: 'seatUnsold',
};
const LOOKS = Object.keys(NAMES) as SeatLook[];

/** Told apart without colour: the number, the passenger, a mark beside them, a clock, a cross. */
function Drawing({ look, number }: { look: SeatLook; number: number }) {
  switch (look) {
    case 'free':
      return number;
    case 'chosen':
      return (
        <>
          <PassengerMark />
          {number}
        </>
      );
    case 'man':
    case 'woman':
      return (
        <>
          <PassengerMark />
          <Icon name={look} />
        </>
      );
    case 'held':
      return <Icon name="time" />;
    case 'unsold':
      return <Icon name="close" />;
  }
}

type Props = {
  number: number;
  look: SeatLook;
  /** Somebody else was faster to the seat that this person had chosen. */
  isLost?: boolean;
  /** What the plan shows is old, so nothing can be chosen. */
  isStale?: boolean;
  onPress: () => void;
};

export const Seat = ({ number, look, isLost = false, isStale = false, onPress }: Props) => (
  <button
    type="button"
    className="seat"
    data-look={look}
    data-lost={isLost}
    data-stale={isStale}
    aria-label={textOf('seat', { number, look: textOf(NAMES[look]) })}
    // The name says it already, so there is no second "pressed".
    disabled={isStale || isLost || !(look === 'free' || look === 'chosen')}
    onClick={onPress}
  >
    <Drawing look={look} number={number} />
  </button>
);

/** Seen from above, the front first, each row from the left of the coach to its right (COACH-7). */
export type SeatPlanRows = (number | 'aisle' | 'door' | null)[][];

type Plan = {
  rows: SeatPlanRows;
  look: (seat: number) => SeatLook;
  onChoose: (seat: number) => void;
  /** The seat that somebody else took a moment ago. */
  lost?: number;
  /** Without internet: from when the plan is. No seat can be pressed then. */
  staleNotice?: ReactNode;
};

/** The plan, what its looks mean, and what happened to it. */
export function SeatPlan({ rows, look, onChoose, lost, staleNotice }: Plan) {
  const isStale = Boolean(staleNotice);
  return (
    <div className="seat-plan">
      <Coach rows={rows}>
        {(number) => (
          <Seat
            number={number}
            look={look(number)}
            isLost={number === lost}
            isStale={isStale}
            onPress={() => onChoose(number)}
          />
        )}
      </Coach>
      {lost !== undefined && (
        <Notice kind="error">
          <Text id="seatLost" values={{ number: lost }} titled />
        </Notice>
      )}
      {isStale && <Notice kind="offline">{staleNotice}</Notice>}
      <SeatKey />
    </div>
  );
}

/** The places of the seats that will come. */
export const LoadingSeatPlan = ({ rows }: { rows: SeatPlanRows }) => (
  <Bones className="seat-plan" count={1}>
    <Coach rows={rows}>{() => <span className="seat" data-look="loading" />}</Coach>
  </Bones>
);

type CoachProps = { rows: SeatPlanRows; children: (seat: number) => ReactNode };

function Coach({ rows, children }: CoachProps) {
  const columns = Math.max(...rows.map((row) => row.length));
  return (
    // The left of the coach is on the left of the screen, although the page reads from the right.
    <div
      className="coach"
      dir="ltr"
      style={{ gridTemplateColumns: `repeat(${columns}, minmax(var(--size-seat-least), var(--size-seat)))` }}
    >
      <span className="coach-driver" dir="rtl" style={{ gridColumn: '1 / span 2', gridRow: 1 }}>
        <Icon name="captain" />
        <Text id="coachDriver" />
      </span>
      {rows.flatMap((row, line) =>
        row.map((cell, column) => {
          const at = { gridRow: line + 2, gridColumn: column + 1 };
          if (typeof cell === 'number')
            return (
              <span key={cell} style={at}>
                {children(cell)}
              </span>
            );
          const door = cell === 'door' && doorAt(rows, line, column);
          if (!door) return null;
          const { wide, high } = door;
          return (
            <span
              key={`door ${line} ${column}`}
              className="coach-door"
              dir="rtl"
              style={{ gridRow: `${line + 2} / span ${high}`, gridColumn: `${column + 1} / span ${wide}` }}
            >
              <Text id="coachDoor" />
            </span>
          );
        }),
      )}
    </div>
  );
}

/** The size of a door whose first place this is. It can take several places. */
function doorAt(rows: SeatPlanRows, line: number, column: number) {
  const isDoor = (row: number, cell: number) => rows[row]?.[cell] === 'door';
  if (isDoor(line - 1, column) || isDoor(line, column - 1)) return undefined;
  let [wide, high] = [1, 1];
  while (isDoor(line, column + wide)) wide++;
  while (isDoor(line + high, column)) high++;
  return { wide, high };
}

/** What each look means, in words (COACH-8). */
const SeatKey = () => (
  <ul className="seat-key" aria-label={textOf('seatKey')}>
    {LOOKS.map((look) => (
      <li key={look}>
        <span className="seat" data-look={look} aria-hidden="true">
          <Drawing look={look} number={4} />
        </span>
        <span>
          <Text id={NAMES[look]} />
        </span>
      </li>
    ))}
  </ul>
);

/** The picture of "no seat": one that is only outlined. */
export const NoSeat = () => <span className="no-seat" aria-hidden="true" />;
