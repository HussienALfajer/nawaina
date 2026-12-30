import {
  type AgentLine,
  type AgentSettlement,
  type AgentStatement,
  type AgentTopUp,
  endAgentSession,
  readAgentStatement,
} from '@nawaina/api-client';
import {
  amount,
  ask,
  Button,
  dayInWords,
  digits,
  failureText,
  hasFailed,
  howMany,
  Icon,
  Notice,
  openingHours,
  PassengerMark,
  Sheet,
  signed,
  syrianDate,
  syrianTime,
  timeLeft,
  useOnline,
  withNewest,
  withOlder,
} from '@nawaina/web';
import { useEffect, useRef, useState } from 'react';
import { Big, Bones, Chevron, Pair, Rate } from './parts.tsx';
import { useSend } from './request.ts';
import { Text, textOf } from './texts.ts';
import { type Account, type Home, useLeft } from './use-home.ts';

/** The smallest note. Less than that cannot be handed over. */
const SMALLEST = 10_00;

export const canTopUp = (home: Home): boolean => home.agent.isActive && home.topUpsOpen;

type Props = {
  account: Account & { home: Home };
  onTopUp: () => void;
  onOpen: (topUp: AgentTopUp) => void;
  /** Whether the agent has read how this one ended. */
  isRead: (topUp: AgentTopUp) => boolean;
  /** The question of the office, which somebody has put aside. */
  settlement: AgentSettlement | undefined;
  onSettlement: () => void;
  onEnded: () => void;
};

export function HomePage({ account, onTopUp, onOpen, isRead, settlement, onSettlement, onEnded }: Props) {
  const { home } = account;
  const { agent, owes } = home;
  const [isAccountOpen, setAccountOpen] = useState(false);
  const online = useOnline();
  const waiting = home.topUps.filter(({ state }) => state === 'waiting');
  // The cash is still in the drawer. What came after it for the same captain says more.
  const unread = home.topUps.filter(
    (one, at) =>
      !['waiting', 'confirmed'].includes(one.state) &&
      !isRead(one) &&
      !home.topUps.slice(0, at).some(({ captain }) => captain.id === one.captain.id),
  );
  return (
    <>
      <header className="home-head">
        <span className="home-mark">
          <PassengerMark />
        </span>
        <span className="words">
          <h1>{agent.shop}</h1>
          <small>
            <Text id="agentOf" />
          </small>
        </span>
        <button
          type="button"
          className="back"
          aria-label={textOf('account')}
          onClick={() => setAccountOpen(true)}
        >
          <Icon name="account" />
        </button>
      </header>
      <main className="contents">
        <Owes home={home} />
        {home.isLate && (
          <Notice kind="warning">
            <Text id="late" values={{ days: daysOf(home.settlementDays) }} titled />
          </Notice>
        )}
        {!agent.isActive ? (
          <Notice kind="warning">
            <Text id={owes >= SMALLEST ? 'stopped' : 'stoppedDone'} />
          </Notice>
        ) : (
          !home.topUpsOpen && (
            <Notice kind="information">
              <Text id={home.hasBegun ? 'closed' : 'notBegun'} titled />
            </Notice>
          )
        )}
        {settlement && (
          <Asked
            account={account}
            endsAt={settlement.endsAt}
            title={<Text id="settleTitle" />}
            of={settlement.amount}
            onPress={onSettlement}
          />
        )}
        {waiting.map((one) => (
          <Asked
            key={one.id}
            account={account}
            endsAt={one.endsAt}
            title={<Text id="waitsFor" values={{ name: one.captain.firstName }} />}
            of={one.amount}
            onPress={() => onOpen(one)}
          />
        ))}
        {unread.map((one) => (
          <button type="button" className="asked" key={one.id} onClick={() => onOpen(one)}>
            <span className="asked-mark">
              <Icon name="information" />
            </span>
            <span className="words">
              <b>
                <Text id={ENDS[one.state as keyof typeof ENDS]} values={{ name: one.captain.firstName }} />
              </b>
              <small>
                <Text id="nothingEntered" values={{ amount: amount(one.amount) }} />
              </small>
            </span>
            <Chevron />
          </button>
        ))}
        {canTopUp(home) && (
          <Button offline={!online} onPress={onTopUp}>
            <Text id={waiting.length > 0 ? 'topUpAnother' : 'topUp'} />
          </Button>
        )}
        <Statement home={home} onEnded={onEnded} />
      </main>
      <AccountSheet
        home={home}
        isOpen={isAccountOpen}
        onClose={() => setAccountOpen(false)}
        onEnded={onEnded}
      />
    </>
  );
}

const ENDS = { declined: 'declined', expired: 'endedLate', cancelled: 'endedByOffice' } as const;

const daysOf = (count: number) =>
  howMany(count, { one: 'يوم واحد', two: 'يومين', few: '{count} أيام', many: '{count} يومًا' });

function Owes({ home }: { home: Home }) {
  const { owes, since } = home;
  const isFirst = since.took === 0 && since.before === 0 && !home.lastSettledAt;
  const what =
    owes < 0 ? (
      <Text id="owedWhat" />
    ) : owes === 0 ? (
      <Text id={isFirst ? 'owesFirst' : 'owesNothing'} />
    ) : since.took === 0 ? (
      <Text id="sinceNothing" />
    ) : (
      <Text
        id={since.before > 0 ? 'sinceBefore' : 'since'}
        values={{
          before: digits(since.before),
          took: digits(since.took),
          share: digits(since.share),
        }}
      />
    );
  return (
    <section className="card owes">
      <span className="quiet">
        <Text id={owes < 0 ? 'owed' : 'owes'} />
      </span>
      <Big of={Math.abs(owes)} />
      <p className="quiet">{what}</p>
      {home.settleBy && !home.isLate && (
        <>
          <div className="rule" />
          <p className="due">
            <Icon name="calendar" />
            <span>
              <Text
                id="settleBy"
                values={{
                  day: <b>{dayInWords(syrianDate(new Date(home.settleBy)), new Date(home.now))}</b>,
                }}
              />
            </span>
          </p>
        </>
      )}
    </section>
  );
}

type AskedProps = {
  account: Pick<Account, 'home' | 'at'>;
  endsAt: string;
  title: React.ReactNode;
  of: number;
  onPress: () => void;
};
/** Something that waits for a person. */
function Asked({ account, endsAt, title, of, onPress }: AskedProps) {
  const left = useLeft(endsAt, account);
  return (
    <button type="button" className="asked" onClick={onPress}>
      <span className="asked-mark">
        <Icon name="time" />
      </span>
      <span className="words">
        <b>{title}</b>
        <small>
          <Text id="waitsForWhat" values={{ amount: amount(of), time: timeLeft(left) }} />
        </small>
      </span>
      <Chevron />
    </button>
  );
}

/** Every line of the account, under its day. */
function Statement({ home, onEnded }: { home: Home; onEnded: () => void }) {
  const [statement, setStatement] = useState<AgentStatement>();
  const [isFailed, setFailed] = useState(false);
  /** By its name: while it is open somebody may take it back. */
  const [opened, setOpened] = useState<string>();
  const [isReading, setReading] = useState(false);
  const online = useOnline();
  const latest = useRef(0);
  /** Something moved in the account. */
  const version = `${home.owes} ${home.since.took} ${home.lastSettledAt}`;

  const read = async (before?: string) => {
    latest.current += 1;
    const mine = latest.current;
    setReading(true);
    const query = before ? { before } : {};
    const answer = await ask((signal) => readAgentStatement({ query, signal }));
    if (mine !== latest.current) return;
    setReading(false);
    if (hasFailed(answer)) {
      if (answer.problem?.code === 'signed_out') onEnded();
      else setFailed(true);
      return;
    }
    setFailed(false);
    setStatement((old) => (before && old ? withOlder(old, answer) : withNewest(answer, old)));
  };
  // biome-ignore lint/correctness/useExhaustiveDependencies: what changes is what is read
  useEffect(() => {
    if (online) void read();
  }, [version, online]);

  if (!statement) {
    if (!isFailed) return online ? <Bones /> : null;
    return (
      <Notice kind="error" action={{ text: <Text id="retry" />, onPress: () => void read() }}>
        <Text id="linesNotOpened" />
      </Notice>
    );
  }
  if (statement.lines.length === 0) return canTopUp(home) ? <First home={home} /> : null;
  const byDay = Map.groupBy(statement.lines, ({ at }) => syrianDate(new Date(at)));
  return (
    <div className="days">
      {[...byDay].map(([day, lines]) => {
        const sum = statement.days.find((one) => one.day === day);
        return (
          <section key={day}>
            <h2>
              <span>{dayInWords(day, new Date(home.now))}</span>
              {sum !== undefined && sum.took > 0 && (
                <span>
                  <Text
                    id={sum.share > 0 ? 'dayTook' : 'dayTookAll'}
                    values={{ took: digits(sum.took), share: digits(sum.share) }}
                  />
                </span>
              )}
            </h2>
            <div className="card lines">
              {lines.map((line) => (
                <button type="button" className="line" key={line.id} onClick={() => setOpened(line.id)}>
                  <span className="words">
                    <b>{titleOf(line)}</b>
                    <small>
                      {syrianTime(new Date(line.at))}
                      {line.kind === 'settlement' && line.by && (
                        <>
                          {'، '}
                          <Text id="receivedBy" values={{ name: line.by }} />
                        </>
                      )}
                    </small>
                  </span>
                  <Signed of={line} />
                  <Chevron />
                </button>
              ))}
            </div>
          </section>
        );
      })}
      {isFailed && (
        <Notice kind="error">
          <Text id="linesNotOpened" />
        </Notice>
      )}
      {statement.next && (
        <Button
          kind="quiet"
          busy={isReading}
          offline={!online}
          onPress={() => void read(statement.next ?? undefined)}
        >
          <Text id="older" />
        </Button>
      )}
      <LineSheet
        line={statement.lines.find(({ id }) => id === opened)}
        home={home}
        onClose={() => setOpened(undefined)}
      />
    </div>
  );
}

const titleOf = ({ kind, captain, takesBack }: AgentLine) =>
  kind === 'topUp' ? (
    captain
  ) : takesBack === 'topUp' ? (
    <Text id="tookBackTopUp" values={{ name: captain }} />
  ) : takesBack === 'settlement' ? (
    <Text id="tookBackSettlement" />
  ) : (
    <Text id={kind === 'settlement' ? 'handedOver' : kind === 'commission' ? 'commission' : 'corrected'} />
  );
const Signed = ({ of: { kind, amount: of, isTakenBack } }: { of: AgentLine }) => (
  <b className="end" dir="ltr" data-in={kind !== 'settlement' && of > 0} data-gone={isTakenBack}>
    {signed(kind === 'settlement' ? -of : of)}
  </b>
);

function LineSheet({
  line,
  home,
  onClose,
}: {
  line: AgentLine | undefined;
  home: Home;
  onClose: () => void;
}) {
  return (
    <Sheet isOpen={line !== undefined} title={line && titleOf(line)} onClose={onClose}>
      {line && (
        <>
          <p className="quiet">
            {dayInWords(syrianDate(new Date(line.at)), new Date(home.now))} {syrianTime(new Date(line.at))}
          </p>
          <dl className="card">
            {line.kind === 'topUp' ? (
              <>
                <Pair name={<Text id="lineTopUp" />}>{amount(line.amount)}</Pair>
                <Pair name={<Text id="lineShare" values={{ rate: <Rate of={line.shareRate ?? 0} /> }} />}>
                  {amount(line.share ?? 0)}
                </Pair>
                <Pair name={<Text id="lineOwes" />}>{amount(line.amount - (line.share ?? 0))}</Pair>
              </>
            ) : line.kind === 'settlement' ? (
              <>
                <Pair name={<Text id="lineHanded" />}>{amount(line.amount)}</Pair>
                {line.by && <Pair name={<Text id="lineBy" />}>{line.by}</Pair>}
                <Pair name={<Text id="lineConfirmed" />}>{syrianTime(new Date(line.at))}</Pair>
              </>
            ) : (
              <>
                <Pair name={<Text id={line.takesBack === 'topUp' ? 'lineTopUpWas' : 'lineAmount'} />}>
                  {amount(Math.abs(line.amount))}
                </Pair>
                {line.takesBack === 'topUp' && Boolean(line.share) && (
                  <Pair name={<Text id="lineShareGone" />}>{amount(Math.abs(line.share ?? 0))}</Pair>
                )}
                {line.reason && <Pair name={<Text id="lineReason" />}>{line.reason}</Pair>}
              </>
            )}
            <div className="rule" />
            <Pair name={<Text id={line.balanceAfter < 0 ? 'lineAfterOwed' : 'lineAfter'} />}>
              {amount(Math.abs(line.balanceAfter))}
            </Pair>
          </dl>
          {line.isTakenBack && (
            <Notice kind="information">
              <Text id="lineGone" />
            </Notice>
          )}
        </>
      )}
    </Sheet>
  );
}

const First = ({ home }: { home: Home }) => (
  <section className="card">
    <b>
      <Text id="firstTitle" />
    </b>
    <ol className="steps">
      <li>
        <Text id="firstOne" />
      </li>
      <li>
        <Text id="firstTwo" />
      </li>
      <li>
        <Text id="firstThree" />
      </li>
    </ol>
    {home.agent.share > 0 && (
      <p className="quiet">
        <Text id="firstShare" values={{ share: <Rate of={home.agent.share} /> }} />
      </p>
    )}
  </section>
);

type AccountProps = { home: Home; isOpen: boolean; onClose: () => void; onEnded: () => void };
function AccountSheet({ home, isOpen, onClose, onEnded }: AccountProps) {
  const { agent, supportPhone } = home;
  const online = useOnline();
  const { send, isBusy, failure } = useSend(onEnded);
  const leave = async () => {
    const answer = await send('leave', (options) => endAgentSession(options));
    if (answer !== undefined && hasFailed(answer)) return;
    onEnded();
  };
  return (
    <Sheet isOpen={isOpen} title={agent.shop} onClose={onClose}>
      <p className="quiet">
        <Text id="accountWhat" />
      </p>
      <dl className="card">
        <Pair name={<Text id="address" />}>{agent.address}</Pair>
        <Pair name={<Text id="hours" />}>{openingHours(agent)}</Pair>
        <Pair name={<Text id="share" />}>
          <Rate of={agent.share} />
        </Pair>
        <Pair name={<Text id="lastSettled" />}>
          {home.lastSettledAt ? (
            dayInWords(syrianDate(new Date(home.lastSettledAt)), new Date(home.now))
          ) : (
            <Text id="neverSettled" />
          )}
        </Pair>
      </dl>
      {supportPhone && (
        <Button
          kind="call"
          onPress={() => {
            location.href = `tel:${supportPhone}`;
          }}
        >
          <Text id="callUs" />
        </Button>
      )}
      {failure && <Notice kind="error">{failureText(failure)}</Notice>}
      <Button kind="quiet" busy={isBusy} offline={!online} onPress={leave}>
        <Text id="signOut" />
      </Button>
    </Sheet>
  );
}
