/** The states of a seat on a departure (docs/domain/coach.md). */
export type SeatState =
  'available' | 'held' | 'awaiting_payment' | 'payment_submitted' | 'sold' | 'blocked' | 'allotted';
export type Passenger = 'man' | 'woman';
export type SeatLook = 'free' | 'chosen' | Passenger | 'held' | 'unsold';

/** What a customer sees of it (the table in docs/specs/M0.3-design-system.md). */
export function seatLook(
  state: SeatState,
  { mine, passenger }: { mine: boolean; passenger: Passenger },
): SeatLook {
  switch (state) {
    case 'available':
      return 'free';
    case 'held':
      return mine ? 'chosen' : 'held';
    case 'awaiting_payment':
    case 'payment_submitted':
    case 'sold':
      return passenger;
    case 'blocked':
    case 'allotted':
      return 'unsold';
  }
}
