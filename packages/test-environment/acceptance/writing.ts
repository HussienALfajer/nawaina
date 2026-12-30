// S-024: what the acceptance tests of the server and of the panel share: phones that write to each other and to the
// team, and that rate a ride.
import type { TestEnvironment } from '../src/index.ts';
import { ask } from './phones.ts';
import { act, type Captain, type Customer, good, type Json, rideIn, THERE } from './rides.ts';

type Phone = { token: string };
export type Message = Json & { number: number; isMine: boolean; text: string; sentAt: string };
export type Chat = Json & { id: string; isOpen: boolean; messages: Message[]; hasMore: boolean };

/** What this phone reads of the conversation of a ride, from the message after this one on. */
export const chatOf = (nawaina: TestEnvironment, { token }: Phone, rideId: unknown, after = 0) =>
  ask(nawaina, 'GET', `rides/${rideId}/messages?after=${after}`, { token });
export const readChat = async (nawaina: TestEnvironment, phone: Phone, rideId: unknown, after = 0) =>
  good(await chatOf(nawaina, phone, rideId, after)) as Chat;
export const wordsIn = (chat: { messages: { text: string }[] }) => chat.messages.map(({ text }) => text);

/** Into the conversation that the phone knows, or into the one of this moment. */
export async function write(
  nawaina: TestEnvironment,
  phone: Phone,
  rideId: unknown,
  text: string,
  { key, conversationId }: { key?: string; conversationId?: string } = {},
) {
  const id = conversationId ?? (await readChat(nawaina, phone, rideId)).id;
  const body = { conversationId: id, text };
  return ask(nawaina, 'POST', `rides/${rideId}/messages`, { token: phone.token, body, ...(key && { key }) });
}
export const markRead = (
  nawaina: TestEnvironment,
  { token }: Phone,
  rideId: unknown,
  conversationId: string,
  number: number,
) => ask(nawaina, 'POST', `rides/${rideId}/messages/read`, { token, body: { conversationId, number } });

export const teamChatOf = async (nawaina: TestEnvironment, { token }: Phone, after = 0) =>
  good(await ask(nawaina, 'GET', `team/messages?after=${after}`, { token })) as Json & {
    messages: (Message & { from: string | null })[];
    unread: number;
  };
export const writeToTeam = (nawaina: TestEnvironment, { token }: Phone, text: string, key?: string) =>
  ask(nawaina, 'POST', 'team/messages', { token, body: { text }, ...(key && { key }) });

/** Everything about the conversations of this ride happened this much earlier. */
export const letChatAge = (nawaina: TestEnvironment, rideId: unknown, days: number, hours = 0) =>
  nawaina.query(`begin; set local session_replication_role = replica;
    update messages set made_at = made_at - make_interval(days => ${days}, hours => ${hours})
      where conversation_id in (select id from conversations where ride_id = '${rideId}');
    update conversations set opened_at = opened_at - make_interval(days => ${days}, hours => ${hours}),
      closed_at = closed_at - make_interval(days => ${days}, hours => ${hours}) where ride_id = '${rideId}';
    commit;`);
/** The same for what this person and the team wrote to each other. */
export const letTeamChatAge = (nawaina: TestEnvironment, { id }: { id: string }, days: number, hours = 0) =>
  nawaina.query(`begin; set local session_replication_role = replica;
    update messages set made_at = made_at - make_interval(days => ${days}, hours => ${hours})
      where conversation_id in (
        select id from conversations where ride_id is null and '${id}' in (customer_id, captain_id));
    commit;`);

export const rate = (
  nawaina: TestEnvironment,
  { token }: Phone,
  rideId: unknown,
  stars: number,
  tags: string[] = [],
  key?: string,
) => ask(nawaina, 'POST', `rides/${rideId}/rating`, { token, body: { stars, tags }, ...(key && { key }) });

/** A ride from the order to the cash. */
export async function wholeRide(
  nawaina: TestEnvironment,
  people: { customer: Customer; captain: Captain },
): Promise<string> {
  const { id, price } = await rideIn(nawaina, 'in_progress', people);
  good(await act(nawaina, people.captain, id, 'finish', { place: THERE, received: price }));
  return id;
}

/** A midnight in Syria goes by for everything that was rated so far. */
export const letANightPass = (nawaina: TestEnvironment) =>
  nawaina.query(`begin; set local session_replication_role = replica;
    update ratings set given_at = given_at - interval '1 day'; commit;`);
