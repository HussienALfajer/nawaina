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
import {
  amount,
  Button,
  digits,
  Icon,
  Nothing,
  Notice,
  openingHours,
  Sheet,
  timeLeft,
  useOnline,
} from '@nawaina/web';
import { type ReactNode, useCallback, useEffect, useState } from 'react';
import { AgentForm } from './AgentForm.tsx';
import { goTo } from './address.ts';
import {
  Amount,
  AmountField,
  Big,
  CURRENCY_OF_SYRIA,
  NOTE,
  Pair,
  Rate,
  ShopState,
  StatementOf,
  whichDay,
} from './money.tsx';
import type { OnePageProps } from './pages.ts';
import { Avatar, LoadingCards, NotOpened, NotRefreshed, OfflineBar, Pill, useToast } from './parts.tsx';
import { Question } from './Question.tsx';
import { failureText } from './request.tsx';
import { AGAIN_AFTER } from './rides.tsx';
import { Text } from './texts.ts';
import { digitsOf } from './typed.ts';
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
          <Settling file={file} readAt={readAt} {...{ mayChange, again, onEnded }} />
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
        <Lines file={file} onEnded={onEnded} />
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

type SettlingProps = {
  file: AgentFile;
  readAt: Date;
  mayChange: boolean;
  again: () => Promise<void>;
  onEnded: () => void;
};
/** How an answer that came is still told, in milliseconds. */
const TOLD_FOR = 15 * 60_000;
/** What the office wrote and the agent has to confirm, and how that ended. */
function Settling({ file, readAt, mayChange, again, onEnded }: SettlingProps) {
  const { shop, settlement } = file.agent;
  const { send, isBusy, failure } = useSend(onEnded);
  const online = useOnline();
  const waits = settlement?.state === 'waiting';
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (!waits) return;
    const timer = setInterval(() => setNow(Date.now()), 1_000);
    return () => clearInterval(timer);
  }, [waits]);
  if (!settlement || settlement.state === 'cancelled') return null;
  /** By the clock of the server, whatever this computer says. */
  const there = Date.parse(file.now) + Math.max(0, now - readAt.getTime());
  const { id, state, by } = settlement;
  if (state !== 'waiting') {
    if (there - Date.parse(settlement.endedAt ?? settlement.endsAt) > TOLD_FOR) return null;
    return (
      <div className="card roomy settling" key={id + state} role="status">
        <Pill kind={state === 'confirmed' ? 'good' : 'warn'}>
          {state === 'confirmed' ? (
            <span>
              <Text id="settlementConfirmed" values={{ shop, amount: amount(settlement.amount) }} />
            </span>
          ) : (
            <Text id={state === 'declined' ? 'settlementDeclined' : 'settlementExpired'} />
          )}
        </Pill>
        <p className="quiet">
          {state === 'confirmed' ? (
            <Text id="settlementBooked" values={{ name: by }} />
          ) : (
            <Text id="settlementNothing" />
          )}
        </p>
      </div>
    );
  }
  const cancel = async () => {
    const answer = await send(
      ['cancel', id],
      (options) => cancelSettlement({ path: { id }, ...options }),
      again,
    );
    // The agent was faster, and that is what the page has to show.
    if (!answer) await again();
  };
  const isOver = failure?.problem?.code === 'handover_over';
  return (
    <div className="card roomy settling" data-waits="true" key={id + state} role="status">
      <b className="with-icon">
        <Icon name="time" />
        <span>
          <Text id="settlementWaits" values={{ shop, amount: amount(settlement.amount) }} />
        </span>
      </b>
      <p className="quiet">
        <Text id="settlementWaitsWhat" /> {/* A screen reader would say every second of it. */}
        <span aria-hidden="true">
          <Text id="timeLeft" values={{ time: timeLeft(Date.parse(settlement.endsAt) - there) }} />
        </span>
      </p>
      {failure && !isOver && <Notice kind="error">{failureText(failure)}</Notice>}
      {mayChange && (
        <button
          type="button"
          className="small-button plain"
          disabled={!online || isBusy}
          aria-busy={isBusy}
          onClick={cancel}
        >
          <Text id="cancelSettlement" />
        </button>
      )}
    </div>
  );
}

type SettleProps = {
  agent: PanelAgent;
  again: () => Promise<void>;
  onSent: () => void;
  onEnded: () => void;
};
/** The cash is counted first. Only what the agent confirms changes the account. */
function Settle({ agent: { id, owes }, again, onSent, onEnded }: SettleProps) {
  const [typed, setTyped] = useState(() => digits(Math.floor(owes / NOTE) * NOTE));
  const { send, isBusy, failure, forgetFailure } = useSend(onEnded);
  const online = useOnline();
  const received = Number(typed.replace(/,/g, '')) * 100;
  const isTooMuch = received > owes;
  const isNoNote = received % NOTE !== 0;
  const code = failure?.problem?.code;
  const save = async () => {
    const answer = await send(
      ['settle', id, received],
      (options) => writeSettlement({ path: { id }, body: { amount: received }, ...options }),
      again,
    );
    if (answer) onSent();
    // What was refused is explained by how the account stands now.
    else await again();
  };
  const context = <Text id="heOwes" values={{ amount: amount(owes) }} />;
  return (
    <>
      <AmountField
        label="amountInPounds"
        unit={CURRENCY_OF_SYRIA}
        value={typed}
        isWrong={isTooMuch || isNoNote}
        onChange={(value) => {
          const whole = digitsOf(value, 6);
          setTyped(whole && digits(Number(whole) * 100));
          forgetFailure();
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
          {context}{' '}
          {owes % NOTE > 0 && received === owes - (owes % NOTE) && (
            <Text id="restStays" values={{ amount: amount(owes % NOTE) }} />
          )}
        </p>
      )}
      <p>
        <Text id="countFirst" />
      </p>
      {failure && (
        <Notice kind="error">
          {code === 'more_than_owed' ? (
            <Text id="moreThanPossible" />
          ) : code === 'handover_waiting' ? (
            <Text id="waitsAlready" />
          ) : (
            failureText(failure)
          )}
        </Notice>
      )}
      <Button
        busy={isBusy}
        offline={!online}
        missing={
          !received ? (
            <Text id="writeAmount" />
          ) : isTooMuch || isNoNote ? (
            <Text id="checkAmount" />
          ) : undefined
        }
        onPress={save}
      >
        <Text id="sendToAgent" />
      </Button>
    </>
  );
}

const Lines = ({ file, onEnded }: { file: AgentFile; onEnded: () => void }) => (
  <StatementOf<AgentLine>
    first={file}
    readOlder={(before, signal) => readAgent({ path: { id: file.agent.id }, query: { before }, signal })}
    onEnded={onEnded}
    titleOf={({ kind, captain }) =>
      kind === 'topUp' ? (
        captain
      ) : (
        <Text id={kind === 'settlement' ? 'broughtUs' : kind === 'commission' ? 'hisShare' : 'correction'} />
      )
    }
    below={({ kind, by }) => kind === 'settlement' && by && <Text id="takenBy" values={{ name: by }} />}
    movedBy={({ kind, amount: of }) => (kind === 'settlement' ? -of : of)}
    details={({ kind, amount: of, share, shareRate, by }) =>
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
        <Pair name={<Text id="theAmount" />}>
          <Amount of={of} />
        </Pair>
      )
    }
    after="owesAfter"
    nothing={<Text id="noTopUps" />}
    nothingWhat={<Text id="noTopUpsWhat" />}
  >
    <Text id="linesOfTwo" />
  </StatementOf>
);
