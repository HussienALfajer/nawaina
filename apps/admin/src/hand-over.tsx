// Cash that somebody of the team counts and the other side confirms: a settlement of an agent, a payout to a captain.
import type { AgentSettlement, CaptainPayout } from '@nawaina/api-client';
import { amount, Button, digits, Icon, Notice, timeLeft, useOnline } from '@nawaina/web';
import { type ReactNode, useEffect, useState } from 'react';
import { AmountField, CURRENCY_OF_SYRIA, NOTE } from './money.tsx';
import { Pill } from './parts.tsx';
import { type Failure, failureText } from './request.tsx';
import { Text, type TextId } from './texts.ts';
import { digitsOf } from './typed.ts';
import { useSend } from './use-send.ts';

const WORDS = {
  settlement: {
    ...{ waits: 'settlementWaits', waitsWhat: 'settlementWaitsWhat', confirmed: 'settlementConfirmed' },
    ...{ declined: 'settlementDeclined', outdated: 'settlementOutdated' },
  },
  payout: {
    ...{ waits: 'payoutWaits', waitsWhat: 'payoutWaitsWhat', confirmed: 'payoutConfirmed' },
    ...{ declined: 'payoutDeclined', outdated: 'payoutOutdated' },
  },
} as const satisfies Record<string, Record<string, TextId>>;

type WaitingProps = {
  kind: keyof typeof WORDS;
  handover: AgentSettlement | CaptainPayout | null;
  /** Who has to say yes. */
  who: string;
  /** By the clock of the server, when the page was read. */
  now: string;
  readAt: Date;
  mayCancel: boolean;
  cancel: (
    id: string,
    options: { headers: { 'Idempotency-Key': string }; signal: AbortSignal },
  ) => ReturnType<Parameters<ReturnType<typeof useSend>['send']>[1]>;
  again: () => Promise<void>;
  onEnded: () => void;
};
/** How an answer that came is still told, in milliseconds. */
const TOLD_FOR = 15 * 60_000;
/** What was counted and still has to be confirmed, and how that ended. */
export function HandOver(props: WaitingProps) {
  const { kind, handover, who, now: read, readAt, mayCancel, cancel, again, onEnded } = props;
  const words = WORDS[kind];
  const { send, isBusy, failure } = useSend(onEnded);
  const online = useOnline();
  const waits = handover?.state === 'waiting';
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (!waits) return;
    const timer = setInterval(() => setNow(Date.now()), 1_000);
    return () => clearInterval(timer);
  }, [waits]);
  if (!handover || (handover.state === 'cancelled' && !handover.isOutdated)) return null;
  /** By the clock of the server, whatever this computer says. */
  const there = Date.parse(read) + Math.max(0, now - readAt.getTime());
  const { id, state, by } = handover;
  const values = { who, amount: amount(handover.amount) };
  if (state !== 'waiting') {
    if (there - Date.parse(handover.endedAt ?? handover.endsAt) > TOLD_FOR) return null;
    return (
      <div className="card roomy settling" key={id + state} role="status">
        <Pill kind={state === 'confirmed' ? 'good' : 'warn'}>
          {state === 'confirmed' ? (
            <span>
              <Text id={words.confirmed} values={values} />
            </span>
          ) : state === 'cancelled' ? (
            <Text id="accountChanged" />
          ) : (
            <Text id={state === 'declined' ? words.declined : 'settlementExpired'} />
          )}
        </Pill>
        <p className="quiet">
          {state === 'confirmed' ? (
            <Text id="settlementBooked" values={{ name: by }} />
          ) : (
            <Text id={state === 'cancelled' ? words.outdated : 'settlementNothing'} />
          )}
        </p>
      </div>
    );
  }
  const stop = async () => {
    const answer = await send(['cancel', id], (options) => cancel(id, options), again);
    // The other side was faster, and that is what the page has to show.
    if (!answer) await again();
  };
  const isOver = failure?.problem?.code === 'handover_over';
  return (
    <div className="card roomy settling" data-waits="true" key={id + state} role="status">
      <b className="with-icon">
        <Icon name="time" />
        <span>
          <Text id={words.waits} values={values} />
        </span>
      </b>
      <p className="quiet">
        <Text id={words.waitsWhat} /> {/* A screen reader would say every second of it. */}
        <span aria-hidden="true">
          <Text id="timeLeft" values={{ time: timeLeft(Date.parse(handover.endsAt) - there) }} />
        </span>
      </p>
      {kind === 'payout' && (
        <p>
          <Text id="stayUntilConfirmed" />
        </p>
      )}
      {failure && !isOver && <Notice kind="error">{failureText(failure)}</Notice>}
      {mayCancel && (
        <button
          type="button"
          className="small-button plain"
          disabled={!online || isBusy}
          aria-busy={isBusy}
          onClick={stop}
        >
          <Text id="cancelSettlement" />
        </button>
      )}
    </div>
  );
}

type CashProps = {
  /** No more than this can change hands. */
  most: number;
  context: ReactNode;
  /** What is said beside the amount as it stands. */
  beside?: (counted: number) => ReactNode;
  first: TextId;
  go: TextId;
  /** Refusals that the amount explains, each with its words. */
  refusals: Partial<Record<string, TextId>>;
  isBusy: boolean;
  failure: Failure | undefined;
  onTyped: () => void;
  onSend: (counted: number) => void;
};
/** The cash is counted first. Only what the other side confirms changes the account. */
export function CountedCash(props: CashProps) {
  const { most, context, beside, first, go, refusals, isBusy, failure, onTyped, onSend } = props;
  const [typed, setTyped] = useState(() => digits(Math.floor(most / NOTE) * NOTE));
  const online = useOnline();
  const counted = Number(typed.replace(/,/g, '')) * 100;
  const isTooMuch = counted > most;
  const isNoNote = counted % NOTE !== 0;
  const refusal = refusals[failure?.problem?.code ?? ''];
  return (
    <>
      <AmountField
        label="amountInPounds"
        unit={CURRENCY_OF_SYRIA}
        value={typed}
        isWrong={isTooMuch || isNoNote}
        onChange={(value) => {
          setTyped(inThousands(value, 6));
          onTyped();
        }}
      />
      {isTooMuch ? (
        <Notice kind="error">
          <Text id="moreThanPossible" /> {context}
        </Notice>
      ) : isNoNote ? (
        <Notice kind="error">
          <Text id="smallestNote" />
        </Notice>
      ) : (
        <p className="quiet centred">
          {context}
          {beside?.(counted)}
        </p>
      )}
      <p>
        <Text id={first} />
      </p>
      {failure && <Notice kind="error">{refusal ? <Text id={refusal} /> : failureText(failure)}</Notice>}
      <Button
        busy={isBusy}
        offline={!online}
        missing={
          !counted ? <Text id="writeAmount" /> : isTooMuch || isNoNote ? <Text id="checkAmount" /> : undefined
        }
        onPress={() => onSend(counted)}
      >
        <Text id={go} />
      </Button>
    </>
  );
}

/** `1,850`, while it is typed. */
export const inThousands = (typed: string, most: number): string => {
  const whole = digitsOf(typed, most);
  return whole && digits(Number(whole) * 100);
};
