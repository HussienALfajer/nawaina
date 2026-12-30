// What the pages about money have in common (S-020).
import type { PanelAgent } from '@nawaina/api-client';
import {
  amount,
  Button,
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

export type Line = { id: string; at: string; balanceAfter: number };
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
  after: TextId;
  nothing: ReactNode;
  nothingWhat?: ReactNode;
  children: ReactNode;
};
/** Every line of an account, under its Syrian day. Nobody can take one away. */
export function StatementOf<Of extends Line>(props: StatementProps<Of>) {
  const { first, readOlder, onEnded, titleOf, below, movedBy, details, after, children } = props;
  const [read, setRead] = useState(first);
  useEffect(() => setRead((now) => withNewest(first, now)), [first]);
  const [opened, setOpened] = useState<Of>();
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
                <button type="button" key={line.id} onClick={() => setOpened(line)}>
                  <span className="two-lines">
                    <b>{titleOf(line)}</b>
                    <small>
                      {syrianTime(new Date(line.at))}
                      {below?.(line)}
                    </small>
                  </span>
                  <b dir="ltr" data-in={movedBy(line) > 0}>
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
      <Sheet
        isOpen={opened !== undefined}
        title={opened && titleOf(opened)}
        onClose={() => setOpened(undefined)}
      >
        {opened && (
          <>
            <p className="quiet">{when(opened.at, now)}</p>
            <div className="card roomy">
              {details(opened)}
              <Pair name={<Text id={after} />}>
                <Amount of={opened.balanceAfter} />
              </Pair>
            </div>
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
