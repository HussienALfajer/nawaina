import { type AgentSettlement, confirmSettlement, declineSettlement } from '@nawaina/api-client';
import {
  amount,
  Button,
  digits,
  failureText,
  hasFailed,
  Notice,
  Rolling,
  Sheet,
  timeLeft,
  useOnline,
} from '@nawaina/web';
import type { ReactNode } from 'react';
import { Big } from './parts.tsx';
import { useSend } from './request.ts';
import { Text } from './texts.ts';
import { type Account, type Home, useLeft } from './use-home.ts';

const MINUTE_MS = 60_000;

type Props = {
  account: Account & { home: Home };
  settlement: AgentSettlement;
  isOpen: boolean;
  onClose: () => void;
  onEnded: () => void;
  onNews: (home?: Home) => void;
};

const TITLES = {
  waiting: 'settleTitle',
  confirmed: 'settled',
  cancelled: 'settleTakenBack',
  declined: 'settleNothing',
  expired: 'settleNothing',
} as const;

/** The office says that it has the cash. Only the agent's own word makes it count. */
export function Settlement({ account, settlement, isOpen, onClose, onEnded, onNews }: Props) {
  const { home } = account;
  const { state, by, isOutdated } = settlement;
  const done = (
    <Button kind="secondary" onPress={onClose}>
      <Text id="done" />
    </Button>
  );
  const what: Record<'cancelled' | 'declined' | 'expired', ReactNode> = {
    // Their yes came, and what they owe had become less meanwhile.
    cancelled: isOutdated ? (
      <Text id="settleOutdated" />
    ) : (
      <Text id="settleTakenBackWhat" values={{ amount: amount(settlement.amount) }} />
    ),
    declined: <Text id="settleDeclined" />,
    expired: <Text id="settleLate" values={{ minutes: timeLeft(home.handoverMinutes * MINUTE_MS) }} />,
  };
  return (
    <Sheet
      isOpen={isOpen}
      title={<Text id={isOutdated ? 'settleNothing' : TITLES[state]} />}
      onClose={onClose}
    >
      {state === 'waiting' ? (
        <Question account={account} settlement={settlement} onEnded={onEnded} onNews={onNews} />
      ) : state === 'confirmed' ? (
        <>
          <div className="balance">
            <span>
              <Text id={home.owes < 0 ? 'owed' : 'settledRest'} />
            </span>
            <div className="price">
              <Rolling>{digits(Math.abs(home.owes))}</Rolling> <small>{amount(0).replace(/^0\s/, '')}</small>
            </div>
            <p role="status">
              <Text id="settledBy" values={{ name: by, amount: amount(settlement.amount) }} />
            </p>
          </div>
          {done}
        </>
      ) : (
        <>
          <p className="quiet" role="status">
            {what[state]}
          </p>
          {done}
        </>
      )}
    </Sheet>
  );
}

function Question({ account, settlement, onEnded, onNews }: Omit<Props, 'isOpen' | 'onClose'>) {
  const left = useLeft(settlement.endsAt, account);
  const online = useOnline();
  const yes = useSend(onEnded);
  const no = useSend(onEnded);
  const path = { id: settlement.id };
  const say = async (sending: typeof yes, make: typeof confirmSettlement) => {
    if (yes.isBusy || no.isBusy) return;
    yes.forgetFailure();
    no.forgetFailure();
    const answer = await sending.send(path, (options) => make({ path, ...options }));
    if (answer) onNews(hasFailed(answer) ? undefined : answer);
  };
  const failure = yes.failure ?? no.failure;
  const code = failure?.problem?.code;
  return (
    <>
      <div className="paid">
        <Big of={settlement.amount} />
        <p>
          <Text id="settleTo" values={{ name: settlement.by }} />
        </p>
      </div>
      {online ? (
        <p className="quiet">
          <Text id="settleWhat" values={{ rest: <b>{amount(account.home.owes - settlement.amount)}</b> }} />
        </p>
      ) : (
        <Notice kind="offline">
          <Text id="settleOffline" />
        </Notice>
      )}
      {failure && code !== 'handover_over' && (
        <Notice kind="error">
          {code === 'more_than_owed' ? <Text id="settleTooMuch" /> : failureText(failure)}
        </Notice>
      )}
      <Button busy={yes.isBusy} offline={!online} onPress={() => say(yes, confirmSettlement)}>
        <Text id="settleYes" values={{ amount: digits(settlement.amount) }} />
      </Button>
      {online && (
        <Button kind="quiet" busy={no.isBusy} onPress={() => say(no, declineSettlement)}>
          <Text id="settleNo" />
        </Button>
      )}
      <p className="quiet centred">
        <Text id="settleLeft" values={{ time: timeLeft(left) }} />
      </p>
    </>
  );
}
