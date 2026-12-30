// What the web applications share: the pieces of every screen, the texts, and how a request behaves.
// Their look is in look.css, which each application imports. `pnpm start` prints the address of a
// page that shows every piece in every state.
export { amount, CURRENCY, digits, signed } from './amount.ts';
export { Button, WaitingButton } from './Button.tsx';
export { type Choice, Choices, LoadingChoices } from './Choices.tsx';
export { Field } from './Field.tsx';
export { howMany, minutesAfter, timeAgo, timeLeft } from './how-many.ts';
export { Icon, type IconName, PassengerMark } from './Icon.tsx';
export { List, LoadingList, Nothing, PlaceTile, placeColour, Row } from './List.tsx';
export { chooseLook, chosenLook, type LookChoice } from './look-choice.ts';
export { calm, move, shake, timeOf } from './motion.ts';
export { Loading, Noon, Waiting } from './Noon.tsx';
export { Notice, type NoticeKind } from './Notice.tsx';
export { type PageChange, Pages } from './Pages.tsx';
export { Pull } from './Pull.tsx';
export { Rolling } from './Rolling.tsx';
export {
  type Answer,
  ask,
  type Failure,
  failureText,
  hasFailed,
  isOurMistake,
  type Sent,
} from './request.tsx';
export { LoadingSeatPlan, NoSeat, Seat, SeatPlan, type SeatPlanRows } from './Seat.tsx';
export { Sheet, SheetPaper } from './Sheet.tsx';
export { Logo, Soon } from './Soon.tsx';
export { type Passenger, type SeatLook, type SeatState, seatLook } from './seat-look.ts';
export { withNewest, withOlder } from './statement.ts';
export {
  dayAndMonth,
  dayInWords,
  openingHours,
  syrianDate,
  syrianDay,
  syrianTime,
  weekday,
} from './syrian-time.ts';
export { type Tab, TabBar } from './TabBar.tsx';
export { Table } from './Table.tsx';
export { Text, textOf, textsFrom } from './Text.tsx';
export { BlankTicket, BookingCard, Ticket } from './Ticket.tsx';
export { GIVE_UP_AFTER_MS } from './time-limit.ts';
export { useBusy, useIntention } from './use-intention.ts';
export { useOnline } from './use-online.ts';
