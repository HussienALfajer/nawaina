import {
  type Agents,
  type CaptainBalance,
  type MoneyPage as Money,
  type OfficeCash,
  readAgents,
  readMoney,
  readOfficeCash,
} from '@nawaina/api-client';
import {
  amount,
  Button,
  digits,
  Field,
  Icon,
  Notice,
  Sheet,
  signed,
  syrianTime,
  useBusy,
  useOnline,
} from '@nawaina/web';
import { type ReactNode, useCallback, useEffect, useState } from 'react';
import { AgentForm } from './AgentForm.tsx';
import { goTo, useAddress } from './address.ts';
import { CommissionTab } from './CommissionTab.tsx';
import { DecisionsTab } from './DecisionsTab.tsx';
import { countOf, seesDecisions, useDecisions } from './decisions.ts';
import { FreePeriodSheet } from './FreePeriodSheet.tsx';
import { Amount, BalanceState, Big, CURRENCY_OF_SYRIA, Rate, ShopState, when, whichDay } from './money.tsx';
import type { PageProps, PersonalPageProps } from './pages.ts';
import {
  Avatar,
  Chips,
  LoadingTable,
  NotOpened,
  NotRefreshed,
  OfflineBar,
  Pill,
  RowLink,
  TableOf,
  useToast,
} from './parts.tsx';
import { ask, type Failure, hasFailed } from './request.tsx';
import { Text, textOf } from './texts.ts';
import { useLastAnswer } from './use-last-answer.ts';

/** Until somebody has stopped typing, in milliseconds. */
const TYPING = 300;
const TABS = ['balances', 'agents', 'decisions', 'settings'] as const;
type Tab = (typeof TABS)[number];
type Show = 'all' | 'paused' | 'belowZero' | 'low';
const showIt = (tab: Tab) => goTo(tab === 'balances' ? '/money' : `/money?show=${tab}`, { instead: true });

/** Support puts mistakes right, and sees neither the sums nor an agent. */
export function MoneyPage(props: PersonalPageProps) {
  if (props.person.permissions.includes('readMoney')) return <AllMoney {...props} />;
  return (
    <>
      <OfflineBar />
      <DecisionsTab {...props} />
    </>
  );
}

/** Whose money is where: what captains have with us, and what agents still bring (F045). */
function AllMoney({ person, onEnded }: PersonalPageProps) {
  const address = useAddress();
  const tabs = TABS.filter((tab) =>
    tab === 'settings'
      ? person.permissions.includes('changeSettings')
      : tab !== 'decisions' || seesDecisions(person),
  );
  const waiting = countOf(useDecisions());
  const tab = tabs.find((one) => one === address.searchParams.get('show')) ?? 'balances';
  const [typed, setTyped] = useState('');
  const [find, setFind] = useState('');
  const [show, setShow] = useState<Show>('all');
  const [isEnding, setEnding] = useState(false);
  const { say, toast } = useToast();
  const online = useOnline();
  useEffect(() => {
    const timer = setTimeout(() => setFind(typed.trim()), TYPING);
    return () => clearTimeout(timer);
  }, [typed]);
  const send = useCallback(
    (signal: AbortSignal) =>
      readMoney({ query: { ...(find && { find }), ...(show !== 'all' && { show }) }, signal }),
    [find, show],
  );
  const { data, at, failure, again, isLoading, isOfAnother } = useLastAnswer<Money>(send, onEnded);
  return (
    <>
      <OfflineBar at={at} />
      {data ? (
        <>
          <NotRefreshed failure={isOfAnother ? undefined : failure} onRetry={again} />
          {data.terms.isFree && !data.terms.freeUntil && tabs.includes('settings') && tab !== 'settings' && (
            <Notice kind="warning" action={{ text: <Text id="setTheEnd" />, onPress: () => setEnding(true) }}>
              <Text id="freeUntilNotSet" />
            </Notice>
          )}
          <Sums money={data} />
          <Chips
            label={textOf('money')}
            choices={tabs.map((value) => ({ value, words: <Tab name={value} waiting={waiting} /> }))}
            chosen={tab}
            onChoose={showIt}
          />
          {tab === 'agents' ? (
            <Shops person={person} onEnded={onEnded} />
          ) : tab === 'decisions' ? (
            <DecisionsTab person={person} onEnded={onEnded} />
          ) : tab === 'settings' ? (
            <CommissionTab onEnded={onEnded} onChanged={again} />
          ) : (
            <>
              <div className="filters">
                <div className="find-line">
                  <Field
                    label={<Text id="findBalance" />}
                    icon="search"
                    value={typed}
                    onChange={(value) => setTyped(value.slice(0, 80))}
                  />
                </div>
                <Chips
                  label={textOf('state')}
                  choices={[
                    { value: 'all', words: <Text id="allBalances" values={{ count: data.counts.all }} /> },
                    // Nobody is paused or runs low as long as nothing is taken.
                    ...(data.terms.isFree
                      ? []
                      : [
                          {
                            value: 'paused' as const,
                            words: <Text id="pausedCount" values={{ count: data.counts.paused }} />,
                          },
                        ]),
                    {
                      value: 'belowZero',
                      words: <Text id="belowZeroCount" values={{ count: data.counts.belowZero }} />,
                    },
                    ...(data.terms.isFree
                      ? []
                      : [
                          {
                            value: 'low' as const,
                            words: <Text id="lowCount" values={{ count: data.counts.low }} />,
                          },
                        ]),
                  ]}
                  chosen={show}
                  onChoose={setShow}
                />
              </div>
              {isOfAnother && failure ? (
                <NotOpened failure={failure} onRetry={again} />
              ) : (
                <Balances
                  // Begins anew with every answer, and with it the older ones.
                  key={at?.getTime()}
                  first={data}
                  query={{ ...(find && { find }), ...(show !== 'all' && { show }) }}
                  isLoading={isLoading || isOfAnother}
                  mayOpen={person.permissions.includes('readCaptains')}
                  onEnded={onEnded}
                />
              )}
            </>
          )}
        </>
      ) : failure ? (
        <NotOpened failure={failure} onRetry={again} />
      ) : (
        online && <LoadingTable />
      )}
      <FreePeriodSheet
        isOpen={isEnding}
        onClose={() => setEnding(false)}
        onEnded={onEnded}
        onSaved={async (words) => {
          setEnding(false);
          say(words);
          await again();
        }}
      />
      {toast}
    </>
  );
}

const Tab = ({ name, waiting }: { name: Tab; waiting: number }) => (
  <>
    <Text id={`money_${name}`} />
    {name === 'decisions' && waiting > 0 && <b className="count">{waiting}</b>}
  </>
);

type StatProps = { name: 'balancesSum' | 'agentsSum' | 'commissionToday' | 'books'; below: ReactNode };
const Stat = ({
  name,
  below,
  kind,
  children,
}: StatProps & { kind?: 'warn' | 'good'; children: ReactNode }) => (
  // biome-ignore lint/a11y/useSemanticElements: a fieldset is for what is filled in
  <div className="card stat" role="group" aria-label={textOf(name)} data-kind={kind}>
    <span>
      <Text id={name} />
    </span>
    <b>{children}</b>
    <small>{below}</small>
  </div>
);

function Sums({ money: { sums, check, terms } }: { money: Money }) {
  const isLate = sums.lateAgents > 0;
  return (
    <>
      {check && !check.isRight && (
        <Notice kind="error">
          <Text id="booksWrongWhat" />
        </Notice>
      )}
      <div className="stats">
        <Stat name="balancesSum" below={<Text id="balancesSumWhat" />}>
          <Big of={sums.captains} />
        </Stat>
        <Stat
          name="agentsSum"
          {...(isLate && { kind: 'warn' })}
          below={
            <button type="button" className="row-link" onClick={() => showIt('agents')}>
              {isLate ? (
                sums.lateAgents === 1 ? (
                  <Text id="oneAgentLate" />
                ) : (
                  <Text id="agentsLate" values={{ count: sums.lateAgents }} />
                )
              ) : (
                <Text id="agentsSumWhat" />
              )}
            </button>
          }
        >
          <Big of={sums.agents} />
        </Stat>
        <Stat
          name="commissionToday"
          below={
            terms.isFree ? (
              <Text id="wouldHaveBeen" values={{ amount: digits(sums.wouldBeToday) }} />
            ) : (
              <Text id="yesterdayWhole" values={{ amount: digits(sums.commissionYesterday) }} />
            )
          }
        >
          <Big of={sums.commissionToday} />
        </Stat>
        <Stat
          name="books"
          kind={check?.isRight ? 'good' : 'warn'}
          below={
            check ? <Text id="checkedAt" values={{ when: when(check.at) }} /> : <Text id="checkedNightly" />
          }
        >
          <Text id={check ? (check.isRight ? 'booksRight' : 'booksWrong') : 'booksNew'} />
        </Stat>
      </div>
    </>
  );
}

type BalancesProps = PageProps & {
  first: Money;
  query: { find?: string; show?: Exclude<Show, 'all'> };
  isLoading: boolean;
  mayOpen: boolean;
};
function Balances({ first, query, isLoading, mayOpen, onEnded }: BalancesProps) {
  const [older, setOlder] = useState<{ captains: CaptainBalance[]; next: string | null }>();
  const [failure, setFailure] = useState<Failure>();
  const { isBusy, begin, end } = useBusy();
  const online = useOnline();
  const next = older ? older.next : first.next;
  const readOn = async () => {
    if (!next || !begin()) return;
    setFailure(undefined);
    const answer = await ask<Money>((signal) => readMoney({ query: { ...query, before: next }, signal }));
    end();
    if (!hasFailed(answer)) {
      setOlder((now) => ({ captains: [...(now?.captains ?? []), ...answer.captains], next: answer.next }));
    } else if (answer.problem?.code === 'signed_out') onEnded();
    else setFailure(answer);
  };
  return (
    <>
      <TableOf
        look="people-table money-table"
        label={textOf('money_balances')}
        columns={[
          textOf('captain'),
          textOf('hisBalance'),
          textOf('commissionToday'),
          textOf('lastTopUp'),
          textOf('itsState'),
        ]}
        rows={[...first.captains, ...(older?.captains ?? [])].map((captain) => {
          const who = (
            <span className="person">
              <Avatar name={captain.name} />
              <span className="two-lines">
                <b>{captain.name}</b>
                <small>
                  {captain.model}، <bdi>{captain.plate}</bdi>
                </small>
              </span>
            </span>
          );
          return {
            id: captain.id,
            cells: [
              mayOpen ? (
                <RowLink key="name" to={`/captains/${captain.id}?show=balance`}>
                  {who}
                </RowLink>
              ) : (
                who
              ),
              <b key="balance">
                <Amount of={captain.balance} />
              </b>,
              <Amount key="today" of={captain.commissionToday} />,
              captain.lastTopUpAt ? when(captain.lastTopUpAt) : <Text key="last" id="notToppedUp" />,
              <BalanceState key="state" {...captain} />,
            ],
          };
        })}
        icon="search"
        nothing={<Text id="noCaptainHere" />}
        nothingWhat={<Text id={query.find ? 'nobodyFoundWhat' : 'nobodyInState'} />}
        isLoading={isLoading}
      />
      {failure && <NotOpened failure={failure} onRetry={readOn} />}
      {next && !failure && (
        <Button kind="secondary" busy={isBusy} offline={!online} onPress={readOn}>
          <Text id="older" />
        </Button>
      )}
    </>
  );
}

const toAgents = (signal: AbortSignal) => readAgents({ signal });
const toCash = (signal: AbortSignal) => readOfficeCash({ signal });

function Shops({ person, onEnded }: PersonalPageProps) {
  const shops = useLastAnswer<Agents>(toAgents, onEnded);
  const cash = useLastAnswer<OfficeCash>(toCash, onEnded);
  const [isOpen, setOpen] = useState(false);
  const { say, toast } = useToast();
  const online = useOnline();
  const { data, failure, again, isLoading } = shops;
  if (!data) {
    return failure ? <NotOpened failure={failure} onRetry={again} /> : online ? <LoadingTable /> : null;
  }
  return (
    <>
      <NotRefreshed failure={failure} onRetry={again} />
      <section className="ride-section">
        <div className="section-head">
          <h2>
            <Text id="whoTopsUp" />
          </h2>
          {person.permissions.includes('changeSettings') && (
            <button type="button" className="small-button with-icon" onClick={() => setOpen(true)}>
              <Icon name="plus" />
              <Text id="addAgent" />
            </button>
          )}
        </div>
        <TableOf
          look="people-table money-table agents-table"
          label={textOf('money_agents')}
          columns={[
            textOf('agent'),
            textOf('bringsUs'),
            textOf('hisShare'),
            textOf('lastSettled'),
            textOf('itsState'),
          ]}
          rows={data.agents.map((agent) => ({
            id: agent.id,
            cells: [
              <RowLink key="shop" to={`/money/${agent.id}`}>
                <span className="person">
                  <Avatar name={agent.shop} />
                  <span className="two-lines">
                    <b>{agent.shop}</b>
                    <small>{agent.address}</small>
                  </span>
                </span>
              </RowLink>,
              <b key="owes">
                <Amount of={agent.owes} />
              </b>,
              agent.share === 0 ? (
                <Text key="share" id="noShare" />
              ) : (
                <span key="share">
                  <Rate of={agent.share} />
                  {agent.ownShare !== null && <Text id="ownShareShort" />}
                </span>
              ),
              agent.lastSettledAt ? whichDay(agent.lastSettledAt) : <Text key="last" id="notSettledYet" />,
              <ShopState key="state" agent={agent} />,
            ],
          }))}
          icon="wallet"
          nothing={<Text id="noAgents" />}
          nothingWhat={<Text id="noAgentsWhat" />}
          isLoading={isLoading}
        />
      </section>
      {cash.data ? (
        <InOffice cash={cash.data} />
      ) : cash.failure ? (
        <NotOpened failure={cash.failure} onRetry={cash.again} />
      ) : null}
      <Sheet isOpen={isOpen} title={<Text id="newAgent" />} onClose={() => setOpen(false)}>
        {isOpen && (
          <AgentForm
            isOwner
            agents={data}
            onEnded={onEnded}
            onSaved={async () => {
              setOpen(false);
              say(<Text id="agentAdded" />);
              await again();
            }}
          />
        )}
      </Sheet>
      {toast}
    </>
  );
}

/** What came and went today, to be counted against the box: from whom or to whom, and by whose hand. */
const InOffice = ({ cash: { total, settlements } }: { cash: OfficeCash }) => (
  <section className="ride-section">
    <div className="section-head">
      <h2>
        <Text id="cashToday" />
      </h2>
      <p className="quiet">
        <Text
          id={total < 0 ? 'moreWentOut' : 'mustBeInBox'}
          values={{
            amount: (
              <b>
                <Amount of={Math.abs(total)} />
              </b>
            ),
          }}
        />
      </p>
    </div>
    {settlements.length === 0 ? (
      <p className="card roomy quiet">
        <Text id="noCashToday" />
      </p>
    ) : (
      <TableOf
        look="people-table cash-table"
        label={textOf('cashToday')}
        columns={[textOf('fromWhom'), textOf('theAmount'), textOf('whoTookOrGave'), textOf('when')]}
        rows={settlements.map(({ id, shop, captain, amount: of, by, at, isTakenBack }) => ({
          id,
          cells: [
            <span key="shop" className="two-lines">
              <b>{captain ?? shop}</b>
              {isTakenBack && (
                <small>
                  <Text id="takenBackSince" />
                </small>
              )}
            </span>,
            <b key="amount" className="one-line">
              <bdi dir="ltr" data-gone={isTakenBack}>
                {signed(of)}
              </bdi>{' '}
              {CURRENCY_OF_SYRIA}
            </b>,
            by,
            <bdi key="at">{syrianTime(new Date(at))}</bdi>,
          ],
        }))}
        icon="wallet"
        nothing=""
        isLoading={false}
      />
    )}
  </section>
);
