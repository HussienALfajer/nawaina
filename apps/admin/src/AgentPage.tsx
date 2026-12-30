import {
  type AgentFile,
  type AgentLine,
  type Agents,
  cancelSettlement,
  type PanelAgent,
  readAgent,
  readAgents,
  returnAgent,
  stopAgent,
  writeSettlement,
} from '@nawaina/api-client';
import { amount, Button, Icon, Nothing, Notice, openingHours, Sheet, useOnline } from '@nawaina/web';
import { type ReactNode, useCallback, useEffect, useState } from 'react';
import { AgentForm } from './AgentForm.tsx';
import { goTo } from './address.ts';
import { secondFor, TakeBack } from './correcting.tsx';
import { CountedCash, HandOver } from './hand-over.tsx';
import { Amount, Big, NOTE, Pair, Rate, ShopState, StatementOf, whichDay } from './money.tsx';
import type { OnePageProps } from './pages.ts';
import { Avatar, LoadingCards, NotOpened, NotRefreshed, OfflineBar, useToast } from './parts.tsx';
import { Question } from './Question.tsx';
import { AGAIN_AFTER } from './rides.tsx';
import { Text } from './texts.ts';
import { useLastAnswer } from './use-last-answer.ts';
import { useSend } from './use-send.ts';

/** One who takes cash from captains: what they owe, line by line, and what they hand over. */
export function AgentPage({ id, person, onEnded, onTitle }: OnePageProps) {
  const send = useCallback(
    (signal: AbortSignal, byItself: boolean) =>
      readAgent({ path: { id }, query: byItself ? { byItself: 'true' } : {}, signal }),
    [id],
  );
  // Somebody stands at the counter and waits for the agent's «نعم».
  const { data, at, failure, again } = useLastAnswer<AgentFile>(send, onEnded, AGAIN_AFTER);
  const online = useOnline();
  const shop = data?.agent.shop;
  useEffect(() => {
    if (shop) onTitle(shop);
  }, [shop, onTitle]);
  return (
    <>
      <OfflineBar at={at} />
      {data && at ? (
        <>
          <NotRefreshed failure={failure} onRetry={again} />
          <Shop file={data} readAt={at} {...{ person, again, onEnded }} />
        </>
      ) : failure?.problem?.code === 'not_found' ? (
        <div className="card">
          <Nothing picture={<Icon name="wallet" />} title={<Text id="noSuchAgent" />} text="">
            <Button kind="secondary" onPress={() => goTo('/money?show=agents')}>
              <Text id="toAgents" />
            </Button>
          </Nothing>
        </div>
      ) : failure ? (
        <NotOpened failure={failure} onRetry={again} />
      ) : (
        online && <LoadingCards />
      )}
    </>
  );
}

type ShopProps = Pick<OnePageProps, 'person' | 'onEnded'> & {
  file: AgentFile;
  readAt: Date;
  again: () => Promise<void>;
};
type Open = 'settle' | 'change' | 'stop' | 'return';
function Shop({ file, readAt, person, again, onEnded }: ShopProps) {
  const { agent } = file;
  const { id, shop, owes, staff, settlement, isActive } = agent;
  const [open, setOpen] = useState<Open>();
  const { say, toast } = useToast();
  const switching = useSend(onEnded);
  const online = useOnline();
  const mayChange = person.permissions.includes('changeMoney');
  const waits = settlement?.state === 'waiting';
  const missing =
    owes < NOTE ? 'owesNothing' : staff?.id === person.id ? 'anotherWrites' : waits ? 'shopWaits' : undefined;
  const close = () => {
    setOpen(undefined);
    switching.forgetFailure();
  };
  const turn = async (isOn: boolean) => {
    const request = { path: { id }, body: { version: agent.version } };
    const answer = await switching.send(
      [isOn ? 'return' : 'stop', id, agent.version],
      (options) => (isOn ? returnAgent({ ...request, ...options }) : stopAgent({ ...request, ...options })),
      again,
    );
    if (answer) close();
  };
  const problem = switching.failure?.problem?.code === 'transition_refused' && (
    <Notice kind="error">
      <Text id="agentChangedMeanwhile" />
    </Notice>
  );
  const small = (words: 'change' | 'stopHim' | 'returnHimToWork', what: Open, look = 'plain') => (
    <button type="button" className={`small-button ${look}`} onClick={() => setOpen(what)}>
      <Text id={words} />
    </button>
  );
  const titles: Record<Open, ReactNode> = {
    settle: <Text id="howMuchFrom" values={{ shop }} />,
    change: <Text id="changeShop" values={{ shop }} />,
    stop: <Text id="stopShop" values={{ shop }} />,
    return: <Text id="returnShop" values={{ shop }} />,
  };
  return (
    <>
      <div className="ride-head person-head">
        <Avatar name={shop} />
        <b>{shop}</b>
        <span className="quiet">
          <bdi>{agent.number}</bdi>، {agent.address}
        </span>
        <ShopState agent={agent} />
      </div>
      <div className="account">
        <div className="account-side">
          <HandOver
            kind="settlement"
            handover={settlement}
            who={shop}
            now={file.now}
            readAt={readAt}
            mayCancel={mayChange}
            cancel={(settlementId, options) => cancelSettlement({ path: { id: settlementId }, ...options })}
            {...{ again, onEnded }}
          />
          <div className="card roomy">
            <span className="quiet">
              <Text id={owes < 0 ? 'weOweHim' : 'bringsUs'} />
            </span>
            <Big of={Math.abs(owes)} />
            {mayChange && (
              <Button
                missing={missing && <Text id={missing} />}
                offline={!online}
                onPress={() => setOpen('settle')}
              >
                <Text id="writeSettlement" />
              </Button>
            )}
          </div>
          <div className="card roomy">
            <Pair name={<Text id="hisShareOfEach" />}>
              {agent.share === 0 ? (
                <Text id="noShare" />
              ) : (
                <>
                  <Rate of={agent.share} />
                  <Text id={agent.ownShare === null ? 'likeOthers' : 'ownShareShort'} />
                </>
              )}
            </Pair>
            <Pair name={<Text id="hisPhone" />}>
              <a className="shown-number" dir="ltr" href={`tel:${agent.phone}`}>
                {agent.phone.replace(/^(\+963)(\d{3})(\d{3})(\d{3})$/, '$1 $2 $3 $4')}
              </a>
            </Pair>
            <Pair name={<Text id="hisHours" />}>{openingHours(agent)}</Pair>
            <Pair name={<Text id="lastSettled" />}>
              {agent.lastSettledAt ? (
                whichDay(agent.lastSettledAt, new Date(file.now))
              ) : (
                <Text id="notSettledYet" />
              )}
            </Pair>
            {agent.isLate && agent.settleBy && (
              <Pair name={<Text id="hadToSettleBy" />}>{whichDay(agent.settleBy, new Date(file.now))}</Pair>
            )}
            {staff && <Pair name={<Text id="ourOffice" />}>{staff.name}</Pair>}
            {mayChange && (
              <div className="actions">
                {small('change', 'change')}
                {isActive ? small('stopHim', 'stop', 'danger') : small('returnHimToWork', 'return', '')}
              </div>
            )}
          </div>
        </div>
        <Lines
          file={file}
          onEnded={onEnded}
          again={again}
          onDone={say}
          mayTakeBack={mayChange && person.permissions.includes('correctBalances')}
        />
      </div>
      <Sheet isOpen={open !== undefined} title={open && titles[open]} onClose={close}>
        {open === 'settle' ? (
          <Settle agent={agent} onEnded={onEnded} again={again} onSent={close} />
        ) : open === 'change' ? (
          <Change
            agent={agent}
            isOwner={person.permissions.includes('changeSettings')}
            onEnded={onEnded}
            onSaved={async () => {
              close();
              say(<Text id="saved" />);
              await again();
            }}
          />
        ) : open === 'stop' ? (
          <Question
            text={
              <>
                <Text id="stopShopWhat" />{' '}
                {owes > 0 && <Text id="stillOwes" values={{ amount: amount(owes) }} />}
              </>
            }
            go="stopHim"
            isDanger
            isBusy={switching.isBusy}
            failure={problem ? undefined : switching.failure}
            onGo={() => turn(false)}
          >
            {problem}
          </Question>
        ) : open === 'return' ? (
          <Question
            text={<Text id="returnShopWhat" />}
            go="returnIt"
            isBusy={switching.isBusy}
            failure={problem ? undefined : switching.failure}
            onGo={() => turn(true)}
          >
            {problem}
          </Question>
        ) : null}
      </Sheet>
      {toast}
    </>
  );
}

const toAgents = (signal: AbortSignal) => readAgents({ signal });
/** The form needs to know who works here and what everybody gets. */
function Change(props: Omit<Parameters<typeof AgentForm>[0], 'agents' | 'agent'> & { agent: PanelAgent }) {
  const { data, failure, again } = useLastAnswer<Agents>(toAgents, props.onEnded);
  // What somebody types is about the shop as it was when they began.
  const [agent] = useState(props.agent);
  if (data) return <AgentForm {...props} agent={agent} agents={data} />;
  return failure ? <NotOpened failure={failure} onRetry={again} /> : <LoadingCards />;
}

type SettleProps = {
  agent: PanelAgent;
  again: () => Promise<void>;
  onSent: () => void;
  onEnded: () => void;
};
function Settle({ agent: { id, owes }, again, onSent, onEnded }: SettleProps) {
  const { send, isBusy, failure, forgetFailure } = useSend(onEnded);
  const save = async (counted: number) => {
    const answer = await send(
      ['settle', id, counted],
      (options) => writeSettlement({ path: { id }, body: { amount: counted }, ...options }),
      again,
    );
    if (answer) onSent();
    // What was refused is explained by how the account stands now.
    else await again();
  };
  const rest = owes % NOTE;
  return (
    <CountedCash
      most={owes}
      context={<Text id="heOwes" values={{ amount: amount(owes) }} />}
      beside={(counted) =>
        rest > 0 && counted === owes - rest && <Text id="restStays" values={{ amount: amount(rest) }} />
      }
      first="countFirst"
      go="sendToAgent"
      refusals={{ more_than_owed: 'moreThanPossible', handover_waiting: 'waitsAlready' }}
      {...{ isBusy, failure }}
      onTyped={forgetFailure}
      onSend={save}
    />
  );
}

type LinesProps = {
  file: AgentFile;
  onEnded: () => void;
  again: () => Promise<void>;
  onDone: (words: ReactNode) => void;
  mayTakeBack: boolean;
};
const Lines = ({ file, onEnded, again, onDone, mayTakeBack }: LinesProps) => (
  <StatementOf<AgentLine>
    first={file}
    readOlder={(before, signal) => readAgent({ path: { id: file.agent.id }, query: { before }, signal })}
    onEnded={onEnded}
    titleOf={({ kind, captain, takesBack }) =>
      kind === 'topUp' ? (
        captain
      ) : takesBack === 'topUp' ? (
        <Text id="tookBackTopUpOf" values={{ name: captain }} />
      ) : takesBack === 'settlement' ? (
        <Text id="tookBackSettlement" />
      ) : (
        <Text id={kind === 'settlement' ? 'broughtUs' : kind === 'commission' ? 'hisShare' : 'correction'} />
      )
    }
    below={({ kind, by, handoverId }) =>
      kind === 'settlement' && (
        <>
          {by && <Text id="takenBy" values={{ name: by }} />}
          {file.waiting.some((one) => one.handoverId === handoverId) && (
            <>
              ، <Text id="takingBackWaitsShort" />
            </>
          )}
        </>
      )
    }
    movedBy={({ kind, amount: of }) => (kind === 'settlement' ? -of : of)}
    details={({ kind, amount: of, share, shareRate, by, takesBack, reason }) =>
      kind === 'topUp' ? (
        <>
          <Pair name={<Text id="tookCash" />}>{amount(of)}</Pair>
          <Pair name={<Text id="hisShareAt" values={{ share: <Rate of={shareRate ?? 0} /> }} />}>
            {amount(share ?? 0)}
          </Pair>
          <Pair name={<Text id="bringsUs" />}>{amount(of - (share ?? 0))}</Pair>
        </>
      ) : kind === 'settlement' ? (
        <>
          <Pair name={<Text id="gaveCash" />}>{amount(of)}</Pair>
          {by && <Pair name={<Text id="whoTookIt" />}>{by}</Pair>}
        </>
      ) : (
        <>
          <Pair name={<Text id={takesBack === 'topUp' ? 'topUpWas' : 'theAmount'} />}>
            <Amount of={takesBack === 'topUp' ? -of : of} />
          </Pair>
          {takesBack === 'topUp' && share !== null && share !== 0 && (
            <Pair name={<Text id="shareWentToo" />}>{amount(Math.abs(share))}</Pair>
          )}
          {reason && <Pair name={<Text id="reason" />}>{reason}</Pair>}
        </>
      )
    }
    actions={({ kind, handoverId, isTakenBack, amount: of }, close) => {
      if (isTakenBack) {
        return (
          <Notice kind="information">
            <Text id={kind === 'settlement' ? 'settlementGone' : 'lineGone'} />
          </Notice>
        );
      }
      if (kind === 'topUp') {
        return (
          <p className="quiet">
            <Text id="topUpsAtCaptain" />
          </p>
        );
      }
      if (kind !== 'settlement' || !handoverId || !mayTakeBack) return null;
      if (file.waiting.some((one) => one.handoverId === handoverId)) {
        return (
          <Notice kind="information">
            <Text id="takingBackWaits" />
          </Notice>
        );
      }
      return (
        <TakeBack
          kind="settlement"
          {...{ handoverId, limit: file.limit, second: secondFor(of, file, 'agent'), onEnded, again }}
          onDone={(words) => {
            close();
            onDone(words);
          }}
        />
      );
    }}
    after="owesAfter"
    nothing={<Text id="noTopUps" />}
    nothingWhat={<Text id="noTopUpsWhat" />}
  >
    <Text id="linesOfTwo" />
  </StatementOf>
);
