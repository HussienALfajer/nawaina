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
  PassengerMark,
  Sheet,
  syrianDate,
  syrianTime,
  timeLeft,
  useOnline,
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
  /** The question of the office, which somebody has put aside. */
  settlement: AgentSettlement | undefined;
  onSettlement: () => void;
  onEnded: () => void;
};

export function HomePage({ account, onTopUp, onOpen, settlement, onSettlement, onEnded }: Props) {
  const { home } = account;
  const { agent, owes } = home;
  const [isAccountOpen, setAccountOpen] = useState(false);
  const online = useOnline();
  const waiting = home.topUps.filter(({ state }) => state === 'waiting');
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

const newerFirst = (fresh: AgentStatement, old: AgentStatement | undefined): AgentStatement => {
  const known = new Set(fresh.lines.map(({ id }) => id));
  const days = new Set(fresh.days.map(({ day }) => day));
  // Lines are never changed or taken away, so what was read before is still right.
  return {
    ...fresh,
    lines: [...fresh.lines, ...(old?.lines.filter(({ id }) => !known.has(id)) ?? [])],
    days: [...fresh.days, ...(old?.days.filter(({ day }) => !days.has(day)) ?? [])],
    next: old ? old.next : fresh.next,
  };
};

/** Every line of the account, under its day. */
function Statement({ home, onEnded }: { home: Home; onEnded: () => void }) {
  const [statement, setStatement] = useState<AgentStatement>();
  const [isFailed, setFailed] = useState(false);
  const [opened, setOpened] = useState<AgentLine>();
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
    setStatement((old) => {
      if (!before || !old) return newerFirst(answer, old);
      const more = newerFirst(old, answer);
      return { ...more, next: answer.next };
    });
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
                <button type="button" className="line" key={line.id} onClick={() => setOpened(line)}>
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
      <LineSheet line={opened} home={home} onClose={() => setOpened(undefined)} />
    </div>
  );
}

const titleOf = ({ kind, captain }: AgentLine) =>
  kind === 'topUp' ? (
    captain
  ) : (
    <Text id={kind === 'settlement' ? 'handedOver' : kind === 'commission' ? 'commission' : 'corrected'} />
  );
const signed = ({ kind, amount: of }: AgentLine) => (kind === 'settlement' ? -of : of);
const Signed = ({ of }: { of: AgentLine }) => {
  const value = signed(of);
  return (
    <b className="end" dir="ltr" data-less={value < 0}>
      {value < 0 ? '−' : '+'}
      {digits(Math.abs(value))}
    </b>
  );
};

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
              <Pair name={<Text id="lineAmount" />}>{amount(line.amount)}</Pair>
            )}
            <div className="rule" />
            <Pair name={<Text id="lineAfter" />}>{amount(line.balanceAfter)}</Pair>
          </dl>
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

const hour = (of: number) => (of === 24 ? textOf('midnight') : `${of}:00`);
/** 3 January 2027 was a Sunday. */
const dayNames = new Intl.DateTimeFormat('ar-SY', { weekday: 'long', timeZone: 'UTC' });
export const weekday = (day: number) => dayNames.format(new Date(Date.UTC(2027, 0, 3 + day)));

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
  const times = { from: hour(agent.opensAt), to: hour(agent.closesAt) };
  return (
    <Sheet isOpen={isOpen} title={agent.shop} onClose={onClose}>
      <p className="quiet">
        <Text id="accountWhat" />
      </p>
      <dl className="card">
        <Pair name={<Text id="address" />}>{agent.address}</Pair>
        <Pair name={<Text id="hours" />}>
          {agent.closedDay === null ? (
            <Text id="everyDay" values={times} />
          ) : (
            <Text id="closedOn" values={{ ...times, day: weekday(agent.closedDay) }} />
          )}
        </Pair>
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
