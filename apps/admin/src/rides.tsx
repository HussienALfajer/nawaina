// What the page of all rides and the page of one ride have in common.
import type { AdminRideRow } from '@nawaina/api-client';
import { amount } from '@nawaina/web';
import { type Kind, Pill } from './parts.tsx';
import { Text, type TextId, textOf } from './texts.ts';

type State = AdminRideRow['state'];
const KIND: Record<State, Kind> = {
  searching: 'warn',
  accepted: 'info',
  arrived: 'info',
  in_progress: 'info',
  completed: 'good',
  no_car: 'warn',
  no_show: 'quiet',
  cancelled: 'quiet',
};
const RUNNING: State[] = ['searching', 'accepted', 'arrived', 'in_progress'];
export const isRunning = (state: State) => RUNNING.includes(state);

/** Nobody pays for a ride that ended without an arrival or a stop on the way. */
export const isFree = ({ state }: Pick<AdminRideRow, 'state'>) => !isRunning(state) && state !== 'completed';

/** Where a ride stands, in words and with a mark of its own shape, so that nobody needs the colour. */
export function RideState({ ride }: { ride: Pick<AdminRideRow, 'state' | 'stopReason'> }) {
  const isStopped = ride.stopReason !== null && !isRunning(ride.state);
  return (
    <Pill kind={isStopped ? 'warn' : KIND[ride.state]}>
      <Text id={isStopped ? 'state_stopped' : (`state_${ride.state}` satisfies TextId)} />
    </Pill>
  );
}

export const placeName = ({ name }: { name: string | null }) => name ?? textOf('unnamedPlace');
/** In whole pounds: what a ride is made of is not paid by itself. */
export const inPounds = (minor: number) => amount(Math.round(minor / 100) * 100);

type Appeals = 'appealLeft' | 'appealLate' | 'reminded';
/** With the word that belongs to the number, such as «4 دقائق». */
export function counted(
  what:
    | 'time'
    | 'minute'
    | 'hour'
    | 'second'
    | 'day'
    | 'month'
    | 'year'
    | 'papersLeft'
    | 'peopleCount'
    | Appeals,
  count: number,
): string {
  const rest = count % 100;
  const form =
    count === 1 ? 'one' : count === 2 ? 'two' : count === 0 || (rest >= 3 && rest <= 10) ? 'few' : 'many';
  return textOf(`${what}_${form}`, { count });
}

/** How often the pages ask again, in milliseconds after each answer. */
export const AGAIN_AFTER = 4_000;
