// S-020: what the acceptance tests of the server, of the agent's page and of the admin panel share: invented shops that
// take cash from captains, and what their browser, a captain's phone and the panel send. Amounts are minor units:
// 1_000_00 is 1,000 SYP.
import { randomUUID } from 'node:crypto';
import type { TestEnvironment } from '../src/index.ts';
import { good, office } from './captains.ts';
import { type Answer, ask, codesFor, inventedNumber } from './phones.ts';
import type { Captain, Json } from './rides.ts';
import { cookieOf, type Staff, send } from './staff.ts';

export const SYP = 100;

export type HandoverState = 'waiting' | 'confirmed' | 'declined' | 'cancelled' | 'expired';
/** As the shop sees its own top-ups and settlements. */
export type AgentHandover = {
  id: string;
  state: HandoverState;
  amount: number;
  createdAt: string;
  endsAt: string;
  endedAt: string | null;
};
export type AgentTopUp = AgentHandover & {
  captain: { id: string; firstName: string; lastName: string; model: string; plate: string };
  /** What stays with the agent, and the rate it comes from, in tenths of a percent. */
  share: number;
  shareRate: number;
};
export type AgentSettlement = AgentHandover & { by: string };
export type AgentHome = Json & {
  now: string;
  agent: Json & { id: string; number: string; shop: string; share: number; isActive: boolean };
  owes: number;
  isLate: boolean;
  settleBy: string | null;
  topUpsOpen: boolean;
  hasBegun: boolean;
  topUps: AgentTopUp[];
  settlement: AgentSettlement | null;
};
/** What a captain's phone gets with its work, and as the answer to a yes or a no. */
export type CaptainHandover = AgentHandover & { shop: string };
export type CaptainMoney = {
  balance: number;
  topUpsOpen: boolean;
  hasBegun: boolean;
  handover: CaptainHandover | null;
};
/** As the panel shows a shop. */
export type PanelAgent = Json & {
  id: string;
  number: string;
  shop: string;
  version: number;
  owes: number;
  isLate: boolean;
  isActive: boolean;
  share: number;
  ownShare: number | null;
  settlement: AgentSettlement | null;
};

export type Agent = { id: string; phone: string; shop: string; cookie: string; version: number };

/** A shop as the form of the panel sends it. */
export const aShop = (about: Json = {}) => ({
  shop: 'مكتبة الأمل',
  phone: inventedNumber(),
  address: 'قرب مدرسة مخترعة',
  opensAt: 9,
  closesAt: 21,
  closedDay: null as number | null,
  ownShare: null as number | null,
  staffId: null as string | null,
  ...about,
});

export const addAgent = async (nawaina: TestEnvironment, staff: Pick<Staff, 'cookie'>, about: Json = {}) =>
  good<{ agent: PanelAgent }>(await office(nawaina, staff, 'POST', 'agents', aShop(about))).agent;

/** Turns top-ups on or off as the owner does it in the panel. */
export const setTopUps = async (
  nawaina: TestEnvironment,
  owner: Pick<Staff, 'cookie'>,
  topUpsOpen: boolean,
) => good(await office(nawaina, owner, 'POST', 'agent-settings', { topUpsOpen }));

type Sent = { body?: unknown; key?: string };
/** A request of the agent's page, which knows its agent by a cookie. */
export async function atShop(
  nawaina: TestEnvironment,
  { cookie }: Pick<Agent, 'cookie'>,
  method: string,
  path: string,
  { body, key }: Sent = {},
): Promise<Answer> {
  const isWrite = method !== 'GET' && method !== 'DELETE';
  const answer = await send(nawaina, method, `agent/${path}`, {
    cookie,
    ...(isWrite && { body: body ?? {} }),
    ...(key && { key }),
  });
  const text = await answer.text();
  return { status: answer.status, body: text ? JSON.parse(text) : {} };
}

export const askForAgentCode = (nawaina: TestEnvironment, number: string, key?: string) =>
  ask(nawaina, 'POST', 'agent/sign-in/codes', { body: { number }, ...(key && { key }) });

export async function agentCodeFor(nawaina: TestEnvironment, number: string): Promise<string> {
  const before = codesFor(nawaina, number).length;
  good(await askForAgentCode(nawaina, number));
  for (const deadline = Date.now() + 5_000; Date.now() < deadline; ) {
    const code = codesFor(nawaina, number)[before];
    if (code) return code;
    await new Promise((done) => setTimeout(done, 20));
  }
  throw new Error('The terminal showed no code');
}

/** The answer itself, because the cookie comes in its head. */
export const enterShop = (nawaina: TestEnvironment, number: string, code: string, key?: string) =>
  send(nawaina, 'POST', 'agent/sign-in/sessions', { body: { number, code }, ...(key && { key }) });

export async function signInAtShop(nawaina: TestEnvironment, number: string): Promise<string> {
  const entered = await enterShop(nawaina, number, await agentCodeFor(nawaina, number));
  if (entered.status !== 201) throw new Error(`${entered.status} ${await entered.text()}`);
  return cookieOf(entered);
}

/** A shop that was added in the panel, and whose owner is signed in on a phone. */
export async function newAgent(
  nawaina: TestEnvironment,
  staff: Pick<Staff, 'cookie'>,
  about: Json = {},
): Promise<Agent> {
  const shop = aShop(about);
  const added = good<{ agent: PanelAgent }>(await office(nawaina, staff, 'POST', 'agents', shop)).agent;
  const cookie = await signInAtShop(nawaina, shop.phone);
  return { id: added.id, phone: shop.phone, shop: shop.shop, cookie, version: added.version };
}

export const homeOf = async (nawaina: TestEnvironment, agent: Pick<Agent, 'cookie'>) =>
  good<AgentHome>(await atShop(nawaina, agent, 'GET', 'home'));

export const lookFor = (
  nawaina: TestEnvironment,
  agent: Pick<Agent, 'cookie'>,
  number: string,
  key?: string,
) => atShop(nawaina, agent, 'POST', 'captains', { body: { number }, ...(key && { key }) });

/** Writes an amount for a captain whom this agent has looked up before. */
export const writeTopUp = (
  nawaina: TestEnvironment,
  agent: Pick<Agent, 'cookie'>,
  captain: Pick<Captain, 'id'>,
  amount: number,
  key?: string,
) =>
  atShop(nawaina, agent, 'POST', 'top-ups', { body: { captainId: captain.id, amount }, ...(key && { key }) });

/** Looks the captain up and writes the amount. Returns the hand-over that waits now. */
export async function offerTopUp(
  nawaina: TestEnvironment,
  agent: Pick<Agent, 'cookie'>,
  captain: Pick<Captain, 'id' | 'number'>,
  amount: number,
): Promise<AgentTopUp> {
  good(await lookFor(nawaina, agent, captain.number));
  const home = good<AgentHome>(await writeTopUp(nawaina, agent, captain, amount));
  const waiting = home.topUps.find((one) => one.captain.id === captain.id && one.state === 'waiting');
  if (!waiting) throw new Error('The new top-up is not on the page');
  return waiting;
}
export const cancelTopUp = (
  nawaina: TestEnvironment,
  agent: Pick<Agent, 'cookie'>,
  id: string,
  key?: string,
) => atShop(nawaina, agent, 'POST', `top-ups/${id}/cancel`, { ...(key && { key }) });

type Say = 'confirm' | 'decline';
/** What the captain answers on their phone. */
export const say = (
  nawaina: TestEnvironment,
  { token }: Pick<Captain, 'token'>,
  id: string,
  answer: Say,
  key = randomUUID(),
) => ask(nawaina, 'POST', `captain/handovers/${id}/${answer}`, { token, body: {}, key });
export const moneyOf = async (nawaina: TestEnvironment, { token }: Pick<Captain, 'token'>) =>
  good(await ask(nawaina, 'GET', 'captain/work', { token })).money as CaptainMoney;

/** Cash from a captain to a shop, confirmed on the captain's phone. */
export async function topUp(
  nawaina: TestEnvironment,
  agent: Pick<Agent, 'cookie'>,
  captain: Captain,
  amount: number,
): Promise<AgentTopUp> {
  const written = await offerTopUp(nawaina, agent, captain, amount);
  good(await say(nawaina, captain, written.id, 'confirm'));
  return written;
}

/** Somebody of the office writes how much arrived. */
export const writeSettlement = (
  nawaina: TestEnvironment,
  staff: Pick<Staff, 'cookie'>,
  { id }: Pick<Agent, 'id'>,
  amount: number,
  key?: string,
) => office(nawaina, staff, 'POST', `agents/${id}/settlements`, { amount }, key);
export async function offerSettlement(
  nawaina: TestEnvironment,
  staff: Pick<Staff, 'cookie'>,
  agent: Pick<Agent, 'id'>,
  amount: number,
): Promise<AgentSettlement> {
  const { settlement } = good<{ agent: PanelAgent }>(
    await writeSettlement(nawaina, staff, agent, amount),
  ).agent;
  if (!settlement) throw new Error('The new settlement is not on the page');
  return settlement;
}
export const answerSettlement = (
  nawaina: TestEnvironment,
  agent: Pick<Agent, 'cookie'>,
  id: string,
  answer: Say,
  key?: string,
) => atShop(nawaina, agent, 'POST', `settlements/${id}/${answer}`, { ...(key && { key }) });
export async function settle(
  nawaina: TestEnvironment,
  staff: Pick<Staff, 'cookie'>,
  agent: Agent,
  amount: number,
): Promise<AgentSettlement> {
  const written = await offerSettlement(nawaina, staff, agent, amount);
  good(await answerSettlement(nawaina, agent, written.id, 'confirm'));
  return written;
}

/** Makes one hand-over this much older, with its entries: as if the time had passed. */
export async function letHandoverAge(nawaina: TestEnvironment, id: string, seconds: number): Promise<void> {
  const older = (table: string, names: string[], where: string) =>
    `update ${table} set ${names.map((name) => `${name} = ${name} - interval '${seconds} seconds'`).join()} where ${where};`;
  await nawaina.query(`begin; set local session_replication_role = replica;
    ${older('cash_handovers', ['created_at', 'ends_at', 'answered_at'], `id = '${id}'`)}
    ${older('ledger_entries', ['occurred_at', 'posted_at'], `source_id = '${id}'`)}
    commit;`);
}

/** What the ledger holds for one captain, agent or account of ours, from its lines and as its owner sees it. */
export async function inLedger(
  nawaina: TestEnvironment,
  kind: 'captain_balance' | 'top_up_agent' | 'agent_shares' | 'cash_received',
  ownerId: string | null = null,
): Promise<number> {
  const [row] = await nawaina.query<{ sum: string }>(
    `select coalesce(sum(l.amount), 0)::text as sum from ledger_accounts a join ledger_lines l on l.account_id = a.id
     where a.kind = $1 and a.owner_id is not distinct from $2::uuid`,
    [kind, ownerId],
  );
  const sum = Number(row?.sum ?? 0);
  return kind === 'captain_balance' ? 0 - sum : sum;
}
/** How many entries belong to a hand-over. */
export async function entriesOf(nawaina: TestEnvironment, id: string): Promise<string[]> {
  const rows = await nawaina.query<{ kind: string }>(
    'select kind from ledger_entries where source_id = $1 order by position',
    [id],
  );
  return rows.map(({ kind }) => kind);
}
