// How the team puts a mistake right on the page of a captain, an agent or a ride (F045, MON-12, MON-15).
import { type AccountLine, correct, type NewCorrection } from '@nawaina/api-client';
import { amount, Button, digits, Notice, useOnline } from '@nawaina/web';
import { type ReactNode, useState } from 'react';
import { useDecisions } from './decisions.ts';
import { inThousands } from './hand-over.tsx';
import { AmountField, CURRENCY_OF_SYRIA } from './money.tsx';
import { Chips } from './parts.tsx';
import { isReason, Reasons } from './Question.tsx';
import { type Failure, failureText } from './request.tsx';
import { Text, type TextId, textOf } from './texts.ts';
import { useSend } from './use-send.ts';

/** As many letters as the server takes. The captain and the agent read them. */
export const LONGEST = 200;

const REFUSALS: Partial<Record<string, TextId>> = {
  ...{ transition_refused: 'somebodyWasFaster', correction_closed: 'somebodyWasFaster' },
  ...{ not_reversible: 'paidOutSince', own_request: 'yourOwnRequest' },
};
export const whyNot = (failure: Failure): ReactNode => {
  const known = REFUSALS[failure.problem?.code ?? ''];
  return known ? <Text id={known} /> : failureText(failure);
};

/** What this person may still move here today without somebody else. */
export type Alone = { alone: number; limit: number };
/** Why somebody else has to say yes. The server knows it where two accounts move. */
type Second = AccountLine['needsSecond'];
export const secondFor = (of: number, { alone, limit }: Alone, whose: 'captain' | 'agent'): Second =>
  of > limit ? 'limit' : of > alone ? whose : null;
/** Said before the button is pressed. The database decides at the moment it is posted. */
const SecondPerson = ({ second, limit }: { second: Second; limit: number }) =>
  second && (
    <Notice kind="warning">
      <Text id={`needsSecond_${second}`} values={{ limit: amount(limit) }} />
    </Notice>
  );

type Sending = {
  onEnded: () => void;
  /** Reads the page again. */
  again: () => Promise<unknown>;
  /** With what is said about it. */
  onDone: (words: ReactNode) => void;
};
/** Sends one correction, and says whether it is posted or waits for the second person. */
export function useCorrecting({ onEnded, again, onDone }: Sending) {
  const { send, ...sending } = useSend(onEnded);
  const decisions = useDecisions();
  return {
    ...sending,
    async ask(body: NewCorrection, posted: TextId, waiting: ReactNode) {
      const answer = await send(
        ['correct', body],
        (options) => correct({ body, ...options }),
        async ({ state }) => {
          await Promise.all([again(), state === 'waiting' && decisions.again()]);
        },
      );
      if (answer) onDone(answer.state === 'posted' ? <Text id={posted} /> : waiting);
      // Somebody may have been faster, and that is what the page has to show.
      else await again();
    },
  };
}
const waitsNow = (second: Second, limit: number) => (
  <Text
    id={
      second === 'limit'
        ? 'waitsForSecond'
        : second === 'share'
          ? 'waitsForSecondShare'
          : 'waitsForSecondToday'
    }
    values={{ limit: amount(limit) }}
  />
);

type AdjustProps = Sending & Alone & { captainId: string };
/** An amount on the balance of a captain, up or down, with the reason that they read. */
export function Adjust({ captainId, alone, limit, ...sending }: AdjustProps) {
  const [way, setWay] = useState<'add' | 'take'>('add');
  const [typed, setTyped] = useState('');
  const [reason, setReason] = useState('');
  const { ask, isBusy, failure, forgetFailure } = useCorrecting(sending);
  const online = useOnline();
  const of = Number(typed.replace(/,/g, '')) * 100;
  const second = secondFor(of, { alone, limit }, 'captain');
  const save = () =>
    ask(
      { captainId, amount: way === 'add' ? of : -of, reason: reason.trim() },
      'correctionPosted',
      waitsNow(second, limit),
    );
  return (
    <>
      <Chips
        label={textOf('theAmount')}
        choices={(['add', 'take'] as const).map((value) => ({
          value,
          words: <Text id={`adjust_${value}`} />,
        }))}
        chosen={way}
        onChoose={(next) => {
          setWay(next);
          forgetFailure();
        }}
      />
      <AmountField
        label="amountInPounds"
        unit={CURRENCY_OF_SYRIA}
        value={typed}
        isWrong={false}
        onChange={(value) => {
          setTyped(inThousands(value, 5));
          forgetFailure();
        }}
      />
      <Reasons
        choices={(['why_mistaken', 'why_ride', 'why_gift'] as const).map((one) => textOf(one))}
        own="reasonForCaptain"
        most={LONGEST}
        reason={reason}
        onChange={setReason}
      />
      <SecondPerson {...{ second, limit }} />
      {failure && <Notice kind="error">{whyNot(failure)}</Notice>}
      <Button
        busy={isBusy}
        offline={!online}
        missing={(!of || !isReason(reason)) && <Text id="fillAbove" />}
        onPress={save}
      >
        <Text id={second ? 'askForYes' : 'writeIt'} />
      </Button>
    </>
  );
}

type Words = Record<'what' | 'go' | 'done' | 'own', TextId> & { reasons: readonly TextId[] };
const TAKEN_BACK = {
  topUp: {
    ...{ what: 'takeTopUpBackWhat', go: 'takeTopUpBack', done: 'topUpTakenBack' },
    ...{ reasons: ['why_shopWroteMore', 'why_anotherCaptain'], own: 'ownWords' },
  },
  payout: {
    ...{ what: 'takePayoutBackWhat', go: 'takePayoutBack', done: 'payoutTakenBack' },
    ...{ reasons: ['why_wroteMore', 'why_notReceived'], own: 'reasonForCaptain' },
  },
  settlement: {
    ...{ what: 'takeSettlementBackWhat', go: 'takeSettlementBack' },
    ...{ done: 'settlementTakenBack', reasons: ['why_wroteMore', 'why_anotherAgent'], own: 'reasonForAgent' },
  },
} as const satisfies Record<string, Words>;

type TakeBackProps = Sending & {
  kind: keyof typeof TAKEN_BACK;
  handoverId: string;
  second: Second;
  limit: number;
};
/** A hand-over that both confirmed by mistake: whole, and once. */
export function TakeBack({ kind, handoverId, second, limit, ...sending }: TakeBackProps) {
  const { what, go, done, reasons, own } = TAKEN_BACK[kind];
  const [reason, setReason] = useState('');
  const { ask, isBusy, failure } = useCorrecting(sending);
  const online = useOnline();
  return (
    <>
      <b>
        <Text id="wasItWrong" />
      </b>
      <Reasons
        choices={reasons.map((one) => textOf(one))}
        own={own}
        most={LONGEST}
        reason={reason}
        onChange={setReason}
      />
      <p>
        <Text id={what} />
      </p>
      <SecondPerson {...{ second, limit }} />
      {failure && <Notice kind="error">{whyNot(failure)}</Notice>}
      <Button
        kind="danger"
        busy={isBusy}
        offline={!online}
        missing={!isReason(reason) && <Text id="needsReasonOrWords" />}
        onPress={() => ask({ handoverId, reason: reason.trim() }, done, waitsNow(second, limit))}
      >
        <Text id={second ? 'askToTakeBack' : go} />
      </Button>
    </>
  );
}

/** Before a yes that gives a commission back, on the page of the ride and at a report. */
export const NeedsSecond = () => (
  <Notice kind="warning">
    <Text id="needsSecondHere" />
  </Notice>
);

type GiveBackProps = Sending & { rideId: string; to: string; commission: number; needsSecond: boolean };
/** The commission of a ride that carries a mark (D-057). */
export function GiveCommissionBack({ rideId, to, commission, needsSecond, ...sending }: GiveBackProps) {
  const [reason, setReason] = useState('');
  const { ask, isBusy, failure } = useCorrecting(sending);
  const online = useOnline();
  return (
    <>
      <div className="card roomy">
        <p className="pair">
          <span>
            <Text id="aRide" />
          </span>{' '}
          <b>{to}</b>
        </p>
        <p className="pair">
          <span>
            <Text id="goesBackToCaptain" />
          </span>{' '}
          <b>
            {digits(commission)} {CURRENCY_OF_SYRIA}
          </b>
        </p>
      </div>
      <Reasons
        choices={(['why_leftEarly', 'why_calculation'] as const).map((one) => textOf(one))}
        own="reasonForCaptain"
        most={LONGEST}
        reason={reason}
        onChange={setReason}
      />
      {needsSecond && <NeedsSecond />}
      {failure && <Notice kind="error">{whyNot(failure)}</Notice>}
      <Button
        busy={isBusy}
        offline={!online}
        missing={!isReason(reason) && <Text id="needsReasonOrWords" />}
        onPress={() =>
          ask({ rideId, reason: reason.trim() }, 'commissionGivenBack', <Text id="waitsForSecondPerson" />)
        }
      >
        <Text id={needsSecond ? 'askToGiveBack' : 'giveCommissionBack'} />
      </Button>
    </>
  );
}
