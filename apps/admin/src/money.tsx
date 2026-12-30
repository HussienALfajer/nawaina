// What the pages about money have in common (S-020).
import type {
  AnnouncedTerms,
  CaptainBalance,
  CommissionTerms,
  LineRide,
  PanelAgent,
} from '@nawaina/api-client';
import {
  amount,
  Button,
  dayAndMonth,
  dayInWords,
  digits,
  Icon,
  Nothing,
  Rolling,
  Sheet,
  signed,
  syrianDate,
  syrianTime,
  useBusy,
  useOnline,
  withNewest,
  withOlder,
} from '@nawaina/web';
import { type ReactNode, useEffect, useState } from 'react';
import { NotOpened, Pill } from './parts.tsx';
import { ask, type Failure, hasFailed } from './request.tsx';
import { Text, type TextId, textOf } from './texts.ts';

/** No smaller note is taken: 10 SYP, in minor units. */
export const NOTE = 10_00;
export const CURRENCY_OF_SYRIA = amount(0).replace(/^0\s/, '');

/** `2.5%`, from tenths of a percent. */
export const Rate = ({ of }: { of: number }) => <bdi dir="ltr">{of / 10}%</bdi>;

/** The same, from hundredths of a percent, as the commission is counted. */
export const Percent = ({ of }: { of: number }) => <Rate of={of / 10} />;

const SECOND = 1000;
/** The end is the first moment that costs something. People read the last day before it. */
export const lastFreeDay = (freeUntil: string) => syrianDate(new Date(Date.parse(freeUntil) - SECOND));
export const startOf = (moment: string) => dayAndMonth(syrianDate(new Date(moment)));

export const TERMS = ['rate', 'capRide', 'capDay', 'capMonth', 'margin'] as const;
export const TermValue = ({ part, of }: { part: string; of: number }) =>
  part === 'rate' ? <Percent of={of} /> : amount(of);
/** What becomes another one with each announcement, beside what counts before it. */
export const changesOf = (terms: CommissionTerms, announced: AnnouncedTerms[]) =>
  announced
    .map((next, at) => ({ ...next, before: announced[at - 1]?.terms ?? terms }))
    .map(({ before, ...next }) => ({
      ...next,
      before,
      changed: TERMS.filter((part) => next.terms[part] !== before[part]),
    }))
    .filter(({ changed }) => changed.length > 0);

/** How a balance stands, in the list and on the page of its captain. */
const STATES = {
  paused: { kind: 'bad', words: 'state_paused' },
  belowZero: { kind: 'warn', words: 'belowZero' },
  low: { kind: 'info', words: 'state_low' },
  enough: { kind: 'good', words: 'enough' },
  free: { kind: 'good', words: 'state_free' },
} as const;
export function BalanceState({ balance, state }: Pick<CaptainBalance, 'balance' | 'state'>) {
  // What is owed is owed, also while nothing more is taken.
  const { kind, words } = STATES[state === 'free' && balance < 0 ? 'belowZero' : state];
  return (
    <Pill kind={kind}>
      <Text id={words} />
    </Pill>
  );
}

/** How much of a cap is taken already. The words say the same as the bar. */
export const CapSoFar = ({ name, taken, cap }: { name: TextId; taken: number; cap: number }) => (
  <div className="cap-so-far">
    <Pair name={<Text id={name} />}>
      <Text id="takenOfCap" values={{ taken: digits(taken), cap: amount(cap) }} />
    </Pair>
    <span aria-hidden="true">
      <i style={{ scale: `${cap === 0 ? 1 : Math.min(1, taken / cap)} 1` }} />
    </span>
  </div>
);

const CAPS = {
  ride: { name: 'term_capRide', of: 'cap' },
  day: { name: 'leftOfDay', of: 'left' },
  month: { name: 'leftOfMonth', of: 'left' },
} as const;
/** The same steps as in «رصيدي» of the captain, so that both read one calculation (CAP-14). */
export function Calculation({ ride }: { ride: LineRide }) {
  const cap = ride.limit && CAPS[ride.limit];
  return (
    <>
      <Pair name={<Text id="priceOfRide" />}>{amount(ride.price)}</Pair>
      <Pair name={<Text id="ourCommissionOf" values={{ rate: <Percent of={ride.rate} /> }} />}>
        {amount(Math.floor((ride.price * ride.rate) / 10_000))}
      </Pair>
      {cap && <Pair name={<Text id={cap.name} />}>{amount(ride[cap.of] ?? 0)}</Pair>}
      <Pair name={<Text id="takenFromHim" />}>
        <Amount of={-ride.amount} />
      </Pair>
    </>
  );
}

/** The amount that a card is about. It turns when it changes while somebody looks. */
export const Big = ({ of }: { of: number }) => (
  <span className="big-amount">
    <Rolling>{of < 0 ? signed(of) : digits(of)}</Rolling> <small>{CURRENCY_OF_SYRIA}</small>
  </span>
);
/** Below zero with the sign on its left, as it is read. */
export const Amount = ({ of }: { of: number }) => (
  <span className="one-line">
    <bdi dir="ltr">{of < 0 ? signed(of) : digits(of)}</bdi> {CURRENCY_OF_SYRIA}
  </span>
);
export const Pair = ({ name, children }: { name: ReactNode; children: ReactNode }) => (
  <p className="pair">
    <span>{name}</span> <b>{children}</b>
  </p>
);

/** «اليوم 18:20», «الأحد 27 كانون الأول 9:15». */
export const when = (at: string, now = new Date()) =>
  `${dayInWords(syrianDate(new Date(at)), now)} ${syrianTime(new Date(at))}`;
export const whichDay = (at: string, now = new Date()) => dayInWords(syrianDate(new Date(at)), now);

export function ShopState({ agent: { isActive, isLate, settlement } }: { agent: PanelAgent }) {
  const [kind, id] = !isActive
    ? (['bad', 'shopStopped'] as const)
    : isLate
      ? (['warn', 'shopLate'] as const)
      : settlement?.state === 'waiting'
        ? (['info', 'shopWaits'] as const)
        : (['good', 'works'] as const);
  return (
    <Pill kind={kind}>
      <Text id={id} />
    </Pill>
  );
}

export type Line = { id: string; at: string; balanceAfter: number; isTakenBack?: boolean };
export type Statement<Of extends Line> = {
  now: string;
  lines: Of[];
  days?: { day: string; took: number; share: number }[];
  next: string | null;
};
type StatementProps<Of extends Line> = {
  first: Statement<Of>;
  readOlder: (
    before: string,
    signal: AbortSignal,
  ) => Parameters<typeof ask<Statement<Of>>>[0] extends (signal: AbortSignal) => infer Sent ? Sent : never;
  onEnded: () => void;
  titleOf: (line: Of) => ReactNode;
  below?: (line: Of) => ReactNode;
  /** By how much the balance moved. */
  movedBy: (line: Of) => number;
  /** What is told about the line that somebody opened. */
  details: (line: Of) => ReactNode;
  /** What can be done with it. `close` when it is done. */
  actions?: (line: Of, close: () => void) => ReactNode;
  after: TextId;
  nothing: ReactNode;
  nothingWhat?: ReactNode;
  children: ReactNode;
};
/** Every line of an account, under its Syrian day. Nobody can take one away. */
export function StatementOf<Of extends Line>(props: StatementProps<Of>) {
  const { first, readOlder, onEnded, titleOf, below, movedBy, details, actions, after, children } = props;
  const [read, setRead] = useState(first);
  useEffect(() => setRead((now) => withNewest(first, now)), [first]);
  const [openedId, setOpenedId] = useState<string>();
  // As it stands now, also when somebody has just taken it back.
  const opened = read.lines.find(({ id }) => id === openedId);
  const close = () => setOpenedId(undefined);
  const [failure, setFailure] = useState<Failure>();
  const { isBusy, begin, end } = useBusy();
  const online = useOnline();
  const now = new Date(first.now);
  const readOn = async () => {
    const { next } = read;
    if (!next || !begin()) return;
    setFailure(undefined);
    const answer = await ask<Statement<Of>>((signal) => readOlder(next, signal));
    end();
    if (!hasFailed(answer)) setRead((before) => withOlder(before, answer));
    else if (answer.problem?.code === 'signed_out') onEnded();
    else setFailure(answer);
  };
  if (read.lines.length === 0) {
    return (
      <div className="card">
        <Nothing picture={<Icon name="wallet" />} title={props.nothing} text={props.nothingWhat ?? ''} />
      </div>
    );
  }
  return (
    <section className="account-days">
      {[...Map.groupBy(read.lines, ({ at }) => syrianDate(new Date(at)))].map(([day, lines]) => {
        const sum = read.days?.find((one) => one.day === day);
        return (
          <section key={day}>
            <h2>
              <span>{dayInWords(day, now)}</span>
              {sum && sum.took > 0 && (
                <span>
                  <Text id="dayTook" values={{ took: digits(sum.took), share: digits(sum.share) }} />
                </span>
              )}
            </h2>
            <div className="card account-lines">
              {lines.map((line) => (
                <button type="button" key={line.id} onClick={() => setOpenedId(line.id)}>
                  <span className="two-lines">
                    <b>{titleOf(line)}</b>
                    <small>
                      {syrianTime(new Date(line.at))}
                      {below?.(line)}
                    </small>
                  </span>
                  <b dir="ltr" data-in={movedBy(line) > 0} data-gone={line.isTakenBack}>
                    {signed(movedBy(line))}
                  </b>
                  <Icon name="onward" />
                </button>
              ))}
            </div>
          </section>
        );
      })}
      {failure && <NotOpened failure={failure} onRetry={readOn} />}
      {read.next && !failure && (
        <Button kind="secondary" busy={isBusy} offline={!online} onPress={readOn}>
          <Text id="older" />
        </Button>
      )}
      <p className="quiet small">{children}</p>
      <Sheet isOpen={opened !== undefined} title={opened && titleOf(opened)} onClose={close}>
        {opened && (
          <>
            <p className="quiet">{when(opened.at, now)}</p>
            <div className="card roomy">
              {details(opened)}
              <Pair name={<Text id={after} />}>
                <Amount of={opened.balanceAfter} />
              </Pair>
            </div>
            {actions?.(opened, close)}
          </>
        )}
      </Sheet>
    </section>
  );
}

type AmountFieldProps = {
  label: TextId;
  unit: string;
  value: string;
  onChange: (value: string) => void;
  isWrong: boolean;
  isShort?: boolean;
};
/** A number that is written large, with its unit beside it. */
export const AmountField = ({ label, unit, value, onChange, isWrong, isShort = false }: AmountFieldProps) => (
  <label className="amount-field" data-wrong={isWrong} data-short={isShort}>
    <input
      dir="ltr"
      inputMode="decimal"
      autoComplete="off"
      aria-label={textOf(label)}
      aria-invalid={isWrong}
      value={value}
      onChange={(event) => onChange(event.target.value)}
    />
    <span aria-hidden="true">{unit}</span>
  </label>
);
/** What was typed as tenths of a percent, or nothing when it is no such share. */
export const rateIn = (typed: string): number | undefined =>
  /^\d{1,3}(\.\d?)?$/.test(typed) ? Math.round(Number(typed) * 10) : undefined;
