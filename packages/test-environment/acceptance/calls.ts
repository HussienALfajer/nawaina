// S-025: what the acceptance tests of the server and of the panel share: phones that call each other inside the app.
import type { TestEnvironment } from '../src/index.ts';
import { ask, changeSetting } from './phones.ts';
import { type Captain, type Customer, good, type Json, listen, rideOf, until, workOf } from './rides.ts';
import { readChat } from './writing.ts';

type Phone = Customer | Captain;
export type Relay = { urls: string[]; username: string; password: string };
export type Signal = {
  number: number;
  round: number;
  kind: 'offer' | 'answer' | 'candidate' | 'again';
  text: string;
};
/** The call of a ride as one side sees it: the one that is on, or how the last one ended. */
export type Call = Json & {
  id: string;
  isMine: boolean;
  startedAt: string;
  rangAt: string | null;
  answeredAt: string | null;
  endedAt: string | null;
  how: string | null;
  ringsUntil: string;
  reconnectSeconds: number;
  relay: Relay | null;
  signals: Signal[];
};
export type RideWithCall = Json & { id: string; canCall?: boolean | null; call?: Call | null };

export const openCalls = (nawaina: TestEnvironment, isOpen = true) =>
  changeSetting(nawaina, 'callsOpen', isOpen);

const isCaptain = (phone: Phone): phone is Captain => 'plate' in phone;
/** The ride as this phone sees it. */
export async function rideSeen(
  nawaina: TestEnvironment,
  phone: Phone,
  rideId: string,
): Promise<RideWithCall> {
  if (isCaptain(phone)) return good(await workOf(nawaina, phone)).ride as RideWithCall;
  return good(await rideOf(nawaina, phone, rideId)) as RideWithCall;
}
export const callSeen = async (nawaina: TestEnvironment, phone: Phone, rideId: string) =>
  (await rideSeen(nawaina, phone, rideId)).call ?? null;

/** Presses «اتصل», in the conversation of this moment. */
export async function call(
  nawaina: TestEnvironment,
  phone: Phone,
  rideId: string,
  { key, conversationId }: { key?: string; conversationId?: string } = {},
) {
  const id = conversationId ?? (await readChat(nawaina, phone, rideId)).id;
  const { token } = phone;
  return ask(nawaina, 'POST', `rides/${rideId}/calls`, {
    ...{ token, body: { conversationId: id } },
    ...(key && { key }),
  });
}
type Step = 'rings' | 'answer' | 'refuse' | 'end' | 'signals';
export const step = (
  nawaina: TestEnvironment,
  { token }: { token: string },
  callId: unknown,
  what: Step,
  body: Json = {},
  key?: string,
) => ask(nawaina, 'POST', `calls/${callId}/${what}`, { token, body, ...(key && { key }) });
export const end = (
  nawaina: TestEnvironment,
  phone: { token: string },
  callId: unknown,
  how: 'done' | 'lost' | 'phone_call' = 'done',
) => step(nawaina, phone, callId, 'end', { how });
export const signal = (
  nawaina: TestEnvironment,
  phone: { token: string },
  callId: unknown,
  { round = 1, kind, text }: { round?: number; kind: Signal['kind']; text: string },
) => step(nawaina, phone, callId, 'signals', { round, kind, text });

/** An open app: its connection, and the ringing that it confirms by itself. */
export async function openApp(nawaina: TestEnvironment, phone: Phone) {
  const line = await listen(nawaina, phone);
  let isOver = false;
  const confirmed = new Set<string>();
  const watching = (async () => {
    for (let read = 0; !isOver; await new Promise((done) => setTimeout(done, 20))) {
      for (; read < line.messages.length; read += 1) {
        const its = (line.messages[read]?.data.ride as RideWithCall | null)?.call;
        if (!its || its.isMine || its.endedAt || its.rangAt || confirmed.has(its.id)) continue;
        confirmed.add(its.id);
        await step(nawaina, phone, its.id, 'rings').catch(() => {});
      }
    }
  })();
  return {
    ...line,
    async close() {
      isOver = true;
      await Promise.all([line.close(), watching]);
    },
  };
}

/** Both on the line. */
export async function talk(
  nawaina: TestEnvironment,
  caller: Phone,
  other: Phone,
  rideId: string,
): Promise<string> {
  const { id } = good(await call(nawaina, caller, rideId)) as Call;
  good(await step(nawaina, other, id, 'rings'));
  good(await step(nawaina, other, id, 'answer'));
  return id;
}

export const howItEnded = (nawaina: TestEnvironment, phone: Phone, rideId: string, longest = 5_000) =>
  until(
    'the end of the call',
    async () => {
      const its = await callSeen(nawaina, phone, rideId);
      return its?.endedAt ? its.how : null;
    },
    longest,
  );

/** Everything about this call happened this much earlier. */
export const letCallAge = (nawaina: TestEnvironment, callId: string, seconds: number) =>
  nawaina.query(`begin; set local session_replication_role = replica;
    update calls set started_at = started_at - interval '${seconds} s', rang_at = rang_at - interval '${seconds} s',
      answered_at = answered_at - interval '${seconds} s', ended_at = ended_at - interval '${seconds} s'
      where id = '${callId}';
    commit;`);
