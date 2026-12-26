import type { ReactNode } from 'react';
import { PassengerMark } from './Icon.tsx';
import { Text } from './Text.tsx';

type Journey = {
  /** The one who runs the coach. */
  company: ReactNode;
  from: ReactNode;
  to: ReactNode;
  day: ReactNode;
  /** In Syria, `07:30`. */
  time: string;
};

const JourneyLines = ({
  from,
  to,
  day,
  time,
  isCancelled,
}: Omit<Journey, 'company'> & { isCancelled: boolean }) => (
  <dl className="journey">
    <div>
      <dt>
        <Text id="from" />
      </dt>
      <dd>{from}</dd>
    </div>
    <div>
      <dt>
        <Text id="to" />
      </dt>
      <dd>{to}</dd>
    </div>
    <div>
      <dt>{day}</dt>
      <dd>{isCancelled ? <s>{time}</s> : time}</dd>
    </div>
  </dl>
);

type Props = Journey & {
  passenger: ReactNode;
  seat: number;
  isCancelled?: boolean;
  /** The code, and what there is to say about the ticket. */
  children?: ReactNode;
};

/** White by day and by night, like paper, so that its code can be read. It lies on yellow. */
export const Ticket = ({ company, passenger, seat, isCancelled = false, children, ...journey }: Props) => (
  <article className="ticket always-day" data-cancelled={isCancelled}>
    <div className="ticket-top">
      <h3>{company}</h3>
      {isCancelled && (
        <p className="ticket-cancelled">
          <Text id="cancelled" />
        </p>
      )}
      <JourneyLines {...journey} isCancelled={isCancelled} />
      {children}
    </div>
    <dl className="stub">
      <PassengerMark />
      <div>
        <dt>
          <Text id="passenger" />
        </dt>
        <dd>{passenger}</dd>
      </div>
      <div className="stub-seat">
        <dt>
          <Text id="seatOfTicket" />
        </dt>
        <dd>{seat}</dd>
      </div>
    </dl>
  </article>
);

type Booking = Journey & {
  /** How much, where and until when. */
  children: ReactNode;
};

/** Before the payment there is no ticket (COACH-4), so this has no stub and no code. */
export const BookingCard = ({ company, children, ...journey }: Booking) => (
  <article className="ticket always-day">
    <div className="ticket-top">
      <h3>
        <Text id="notPaid" />
      </h3>
      <p>{company}</p>
      <JourneyLines {...journey} isCancelled={false} />
      {children}
    </div>
  </article>
);

/** The same white card while the ticket is opened, or when there is none. */
export const BlankTicket = ({ children }: { children: ReactNode }) => (
  <div className="ticket always-day">
    <div className="ticket-top">{children}</div>
  </div>
);
