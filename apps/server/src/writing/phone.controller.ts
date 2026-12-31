// What both apps write: to each other during a ride, and to the team at any time (F011).
import { Body, Controller, Get, HttpCode, Inject, Param, Post, Query } from '@nestjs/common';
import { ApiOperation, ApiQuery, ApiResponse } from '@nestjs/swagger';
import { sql } from 'kysely';
import { z } from 'zod';
import { Database } from '../database/database.ts';
import { IdempotencyKey } from '../http/idempotency-key.ts';
import { ProblemError } from '../http/problem.ts';
import { PhoneSessions } from '../phone/sessions.ts';
import { idIn, OneRide } from '../rides/customer.controller.ts';
import { Bearer, ForPhones } from '../rides/person.ts';
import { numbersNow } from '../settings/settings.ts';
import { firstOf, MessageText, markRead, messagesAfter, noChat, writeMessage } from './chats.ts';
import { type PhonePerson, whoAsks, whoAsksAboutARide } from './who.ts';

const Moment = z.iso.datetime();
const Text = MessageText.describe('1 to 500 characters. Shown as plain text everywhere.');
const ChatMessage = z
  .object({
    number: z
      .int()
      .describe('The order, by the server. Where somebody deleted the account, numbers are missing.'),
    isMine: z.boolean(),
    text: z.string(),
    sentAt: Moment,
  })
  .meta({ id: 'ChatMessage' });
type ChatMessage = z.infer<typeof ChatMessage>;
const HasMore = z.boolean().describe('Ask again, after the last one of these.');
const Chat = z
  .object({
    id: z
      .uuid()
      .describe('Goes with every message, so that none reaches another captain than it was meant for.'),
    isOpen: z.boolean(),
    closedAt: Moment.nullable(),
    messages: z.array(ChatMessage),
    hasMore: HasMore,
    keptDays: z.int().describe('So many days after the end the messages are erased.'),
  })
  .meta({ id: 'Chat' });
type Chat = z.infer<typeof Chat>;
const NewMessage = z.object({ conversationId: z.uuid(), text: Text }).meta({ id: 'NewMessage' });
type NewMessage = z.infer<typeof NewMessage>;
const ReadChat = z
  .object({ conversationId: z.uuid(), number: z.int().min(0).describe('The last one that was seen.') })
  .meta({ id: 'ReadChat' });
type ReadChat = z.infer<typeof ReadChat>;

const TeamMessage = ChatMessage.extend({
  from: z.string().nullable().describe('The first name of whoever answered. Null with your own.'),
}).meta({ id: 'TeamMessage' });
type TeamMessage = z.infer<typeof TeamMessage>;
const TeamChat = z
  .object({
    messages: z.array(TeamMessage),
    hasMore: HasMore,
    last: z.int(),
    unread: z.int().describe('Answers that were not read.'),
    isWaiting: z.boolean().describe('Nobody has answered the last message.'),
    keptDays: z.int().describe('So many days after it was written a message is erased.'),
  })
  .meta({ id: 'TeamChat' });
type TeamChat = z.infer<typeof TeamChat>;
const NewTeamMessage = z.object({ text: Text }).meta({ id: 'NewTeamMessage' });
type NewTeamMessage = z.infer<typeof NewTeamMessage>;
const ReadTeamChat = z.object({ number: z.int().min(0) }).meta({ id: 'ReadTeamChat' });
type ReadTeamChat = z.infer<typeof ReadTeamChat>;

const After = () =>
  ApiQuery({
    ...{ name: 'after', required: false, schema: { type: 'integer', minimum: 0 } },
    description: 'The number of the last message that the phone has.',
  });
const numberIn = (after: string | undefined): number => {
  if (after === undefined) return 0;
  if (!/^\d{1,9}$/.test(after)) throw new ProblemError(400, 'validation_failed', 'after is a number');
  return Number(after);
};

type Row = Awaited<ReturnType<typeof messagesAfter>>['rows'][number];
const shape = ({ number, writer, text, made_at }: Omit<Row, 'name'>): ChatMessage => ({
  ...{ number, isMine: writer !== 'staff', text },
  sentAt: made_at.toISOString(),
});

@Controller('v1')
export class PhoneChatController {
  readonly #database: Database;
  readonly #sessions: PhoneSessions;

  constructor(@Inject(Database) database: Database, @Inject(PhoneSessions) sessions: PhoneSessions) {
    this.#database = database;
    this.#sessions = sessions;
  }

  @Get('rides/:id/messages')
  @ForPhones()
  @OneRide()
  @After()
  @ApiOperation({
    operationId: 'getRideChat',
    description: 'For the customer of the ride, and for each captain what they wrote with this customer.',
  })
  @ApiResponse({ status: 200, description: 'The messages after that one', standardSchema: Chat })
  async chat(
    @Bearer() token: string | undefined,
    @Param('id') id: string,
    @Query('after') after: string | undefined,
  ): Promise<Chat> {
    const who = await whoAsksAboutARide(this.#sessions, token);
    // The one of this moment: a ride that changed its captain has several.
    const conversation = await this.#ofRide(who, idIn(id))
      .orderBy('opened_at', 'desc')
      .limit(1)
      .executeTakeFirst();
    if (!conversation) throw noChat();
    const [{ rows, hasMore }, { chatDays }] = await Promise.all([
      messagesAfter(this.#database, conversation.id, numberIn(after)),
      numbersNow(this.#database, 'chatDays'),
    ]);
    return {
      id: conversation.id,
      isOpen: conversation.closed_at === null,
      closedAt: conversation.closed_at?.toISOString() ?? null,
      messages: rows.map((row) => ({ ...shape(row), isMine: row.writer === who.side })),
      ...{ hasMore, keptDays: chatDays },
    };
  }

  @Post('rides/:id/messages')
  @ForPhones()
  @OneRide()
  @ApiOperation({
    operationId: 'writeMessage',
    description: 'With the same key until there is an answer. `chat_closed` when the conversation has ended.',
  })
  @ApiResponse({ status: 201, description: 'As it stands in the conversation', standardSchema: ChatMessage })
  async write(
    @IdempotencyKey() key: string,
    @Bearer() token: string | undefined,
    @Param('id') id: string,
    @Body({ schema: NewMessage }) { conversationId, text }: NewMessage,
  ): Promise<ChatMessage> {
    const who = await whoAsksAboutARide(this.#sessions, token);
    await this.#theirs(who, idIn(id), conversationId);
    const message = await this.#database
      .transaction()
      .execute((trx) => writeMessage(trx, conversationId, who, { key, text }));
    return shape(message);
  }

  @Post('rides/:id/messages/read')
  @HttpCode(204)
  @ForPhones()
  @OneRide()
  @ApiOperation({ operationId: 'readRideChat', description: 'It never goes back, so it needs no order.' })
  @ApiResponse({ status: 204, description: 'The news of these messages are gone' })
  async read(
    @IdempotencyKey() _key: string,
    @Bearer() token: string | undefined,
    @Param('id') id: string,
    @Body({ schema: ReadChat }) { conversationId, number }: ReadChat,
  ): Promise<void> {
    const who = await whoAsksAboutARide(this.#sessions, token);
    await markRead(this.#database, await this.#theirs(who, idIn(id), conversationId), who.side, number);
    // Only their own phone. Whether something was read is nobody else's business.
    await sql`select pg_notify('live', ${who.id})`.execute(this.#database);
  }

  @Get('team/messages')
  @ForPhones()
  @After()
  @ApiOperation({ operationId: 'getTeamChat', description: 'Also for somebody who is suspended.' })
  @ApiResponse({ status: 200, description: 'The messages after that one', standardSchema: TeamChat })
  async teamChat(
    @Bearer() token: string | undefined,
    @Query('after') after: string | undefined,
  ): Promise<TeamChat> {
    const who = await whoAsks(this.#sessions, token);
    const [conversation, { teamChatDays: keptDays }] = await Promise.all([
      this.#withTeam(who).executeTakeFirst(),
      numbersNow(this.#database, 'teamChatDays'),
    ]);
    if (!conversation) {
      return { messages: [], hasMore: false, last: 0, unread: 0, isWaiting: false, keptDays };
    }
    const [{ rows, hasMore }, { unread }] = await Promise.all([
      messagesAfter(this.#database, conversation.id, numberIn(after)),
      this.#database
        .selectFrom('messages')
        .select(sql<number>`count(*)::int`.as('unread'))
        .where('conversation_id', '=', conversation.id)
        .where('writer', '=', 'staff')
        .where('number', '>', conversation[`${who.side}_read`])
        .executeTakeFirstOrThrow(),
    ]);
    return {
      messages: rows.map((row) => ({ ...shape(row), from: firstOf(row.name) })),
      ...{ hasMore, last: conversation.last_number, unread, isWaiting: conversation.waits_since !== null },
      keptDays,
    };
  }

  @Post('team/messages')
  @ForPhones()
  @ApiOperation({ operationId: 'writeToTeam' })
  @ApiResponse({ status: 201, description: 'It waits for an answer', standardSchema: TeamMessage })
  async writeToTeam(
    @IdempotencyKey() key: string,
    @Bearer() token: string | undefined,
    @Body({ schema: NewTeamMessage }) { text }: NewTeamMessage,
  ): Promise<TeamMessage> {
    const who = await whoAsks(this.#sessions, token);
    const message = await this.#database.transaction().execute(async (trx) => {
      await trx
        .insertInto('conversations')
        .values(who.side === 'customer' ? { customer_id: who.id } : { captain_id: who.id })
        .onConflict((on) => on.doNothing())
        .execute();
      const { id } = await this.#withTeam(who, trx).executeTakeFirstOrThrow();
      return writeMessage(trx, id, who, { key, text });
    });
    return { ...shape(message), from: null };
  }

  @Post('team/messages/read')
  @HttpCode(204)
  @ForPhones()
  @ApiOperation({ operationId: 'readTeamChat' })
  @ApiResponse({ status: 204, description: 'These answers are no news any more' })
  async readTeam(
    @IdempotencyKey() _key: string,
    @Bearer() token: string | undefined,
    @Body({ schema: ReadTeamChat }) { number }: ReadTeamChat,
  ): Promise<void> {
    const who = await whoAsks(this.#sessions, token);
    const conversation = await this.#withTeam(who).executeTakeFirst();
    if (conversation) await markRead(this.#database, conversation, who.side, number);
  }

  #ofRide = ({ side, id }: PhonePerson, rideId: string) =>
    this.#database
      .selectFrom('conversations')
      .selectAll()
      .where('ride_id', '=', rideId)
      .where(side === 'customer' ? 'customer_id' : 'captain_id', '=', id);

  async #theirs(who: PhonePerson, rideId: string, conversationId: string) {
    const conversation = await this.#ofRide(who, rideId).where('id', '=', conversationId).executeTakeFirst();
    if (!conversation) throw noChat();
    return conversation;
  }

  #withTeam = ({ side, id }: PhonePerson, db: Pick<Database, 'selectFrom'> = this.#database) =>
    db
      .selectFrom('conversations')
      .selectAll()
      .where('ride_id', 'is', null)
      .where(side === 'customer' ? 'customer_id' : 'captain_id', '=', id);
}
