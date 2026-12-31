// «المحادثات» in the panel, and the chat of a ride from an alarm. No other address gives the team the chat of a ride.
import { createHash } from 'node:crypto';
import { Body, Controller, Get, HttpCode, Inject, Param, Post, Query } from '@nestjs/common';
import { ApiOperation, ApiQuery, ApiResponse } from '@nestjs/swagger';
import { type Kysely, sql } from 'kysely';
import { z } from 'zod';
import { Database } from '../database/database.ts';
import type { DB } from '../database/schema.generated.ts';
import { IdempotencyKey } from '../http/idempotency-key.ts';
import { once } from '../http/once.ts';
import { Problem, ProblemError } from '../http/problem.ts';
import { Id, OneRide } from '../rides/customer.controller.ts';
import { noAlarm } from '../safety/alarms.ts';
import { SIDES } from '../safety/news.ts';
import { writeLog } from '../staff/audit-log.ts';
import { ByItself, Staff, StaffOnly } from '../staff/gate.ts';
import type { Person } from '../staff/sessions.ts';
import { MessageText, messagesAfter, PAGE, writeMessage } from './chats.ts';

const Moment = z.iso.datetime();
/** Besides everybody who waits: those who were answered last. */
const ANSWERED = 50;
const WAITING = 200;

const ConversationRow = z
  .object({
    id: z.uuid(),
    side: z.enum(SIDES),
    name: z.string(),
    text: z.string().nullable().describe('The last message. Null when all of them were erased by time.'),
    isOurs: z.boolean().describe('The team wrote it.'),
    lastAt: Moment,
    waitsSince: Moment.nullable().describe('From the first message that nobody has answered.'),
  })
  .meta({ id: 'ConversationRow' });
const Conversations = z
  .object({
    now: Moment,
    waiting: z.int(),
    conversations: z
      .array(ConversationRow)
      .describe('Whoever waits first, the longest on top. Then those who were answered, the latest on top.'),
  })
  .meta({ id: 'Conversations' });
type Conversations = z.infer<typeof Conversations>;
const ConversationPage = z
  .object({
    id: z.uuid(),
    now: Moment,
    side: z.enum(SIDES),
    name: z.string(),
    firstName: z.string(),
    waitsSince: Moment.nullable(),
    messages: z.array(
      z
        .object({
          number: z.int(),
          by: z.enum(['person', 'team']),
          name: z.string().nullable().describe('Of whoever answered. Null with the person.'),
          isMe: z.boolean(),
          text: z.string(),
          sentAt: Moment,
        })
        .meta({ id: 'ConversationMessage' }),
    ),
    hasOlder: z.boolean().describe('Ask with `before` for the ones before these.'),
  })
  .meta({ id: 'ConversationPage' });
type ConversationPage = z.infer<typeof ConversationPage>;
const Answer = z
  .object({
    text: MessageText,
    seen: z.int().min(0).describe('The last message on the page. A question after it goes on waiting.'),
  })
  .meta({ id: 'ConversationAnswer' });
type Answer = z.infer<typeof Answer>;
const AlarmChat = z
  .object({
    messages: z.array(
      z
        .object({ number: z.int(), by: z.enum(SIDES), text: z.string(), sentAt: Moment })
        .meta({ id: 'AlarmMessage' }),
    ),
  })
  .meta({ id: 'AlarmChat' });
type AlarmChat = z.infer<typeof AlarmChat>;

const OneQuery = z.object({ byItself: ByItself });
const PageQuery = OneQuery.extend({ before: z.coerce.number().int().min(1).optional() });
const Failure = () =>
  ApiResponse({ status: 'default', description: 'Refused or failed', standardSchema: Problem });

const people = (db: Kysely<DB>) =>
  db
    .selectFrom('conversations as c')
    .leftJoin('customers as u', 'u.id', 'c.customer_id')
    .leftJoin('captains as k', 'k.id', 'c.captain_id')
    // The chat of a ride is never among them, whoever asks and with whichever ID.
    .where('c.ride_id', 'is', null)
    .select([
      ...(['c.id', 'c.customer_id', 'c.last_at', 'c.opened_at', 'c.waits_since', 'c.last_number'] as const),
      sql<string>`coalesce(u.first_name, k.first_name)`.as('first_name'),
      sql<string>`coalesce(u.last_name, k.last_name)`.as('last_name'),
      sql<Date>`clock_timestamp()`.as('now'),
    ]);

@Controller('v1/admin')
export class PanelChatController {
  readonly #database: Database;

  constructor(@Inject(Database) database: Database) {
    this.#database = database;
  }

  @Get('conversations')
  @StaffOnly('answerPeople')
  @ApiOperation({ operationId: 'readConversations' })
  @ApiResponse({ status: 200, description: 'The page «المحادثات»', standardSchema: Conversations })
  @Failure()
  async list(@Query({ schema: OneQuery }) _query: z.infer<typeof OneQuery>): Promise<Conversations> {
    const rows = people(this.#database)
      .leftJoinLateral(
        (eb) =>
          eb
            .selectFrom('messages as m')
            .select(['m.text', 'm.writer'])
            .whereRef('m.conversation_id', '=', 'c.id')
            .orderBy('m.number', 'desc')
            .limit(1)
            .as('m'),
        (join) => join.onTrue(),
      )
      .select(['m.text', 'm.writer']);
    const [waiting, answered, counted] = await Promise.all([
      rows
        .where('c.waits_since', 'is not', null)
        .orderBy('c.waits_since')
        .orderBy('c.id')
        .limit(WAITING)
        .execute(),
      rows
        .where('c.waits_since', 'is', null)
        .where('c.last_at', 'is not', null)
        .orderBy('c.last_at', 'desc')
        .limit(ANSWERED)
        .execute(),
      this.#database
        .selectFrom('conversations')
        .select([
          sql<number>`count(*) filter (where waits_since is not null)::int`.as('waiting'),
          sql<Date>`clock_timestamp()`.as('now'),
        ])
        .executeTakeFirstOrThrow(),
    ]);
    // Somebody may have been answered between the two questions.
    const all = [...waiting, ...answered.filter(({ id }) => !waiting.some((row) => row.id === id))];
    return {
      now: counted.now.toISOString(),
      waiting: counted.waiting,
      conversations: all.map((row) => ({
        id: row.id,
        side: row.customer_id ? 'customer' : 'captain',
        name: `${row.first_name} ${row.last_name}`,
        text: row.text,
        isOurs: row.writer === 'staff',
        lastAt: (row.last_at ?? row.opened_at).toISOString(),
        waitsSince: row.waits_since?.toISOString() ?? null,
      })),
    };
  }

  @Get('conversations/:id')
  @StaffOnly('answerPeople')
  @OneRide()
  @ApiQuery({ name: 'before', required: false, schema: { type: 'integer', minimum: 1 } })
  @ApiOperation({ operationId: 'readConversation' })
  @ApiResponse({ status: 200, description: 'The last messages', standardSchema: ConversationPage })
  @Failure()
  one(
    @Staff() person: Person,
    @Param('id') id: string,
    @Query({ schema: PageQuery }) { before }: z.infer<typeof PageQuery>,
  ): Promise<ConversationPage> {
    return this.#page(id, person.id, before);
  }

  @Post('conversations/:id/answers')
  @HttpCode(200)
  @StaffOnly('answerPeople')
  @OneRide()
  @ApiOperation({ operationId: 'answerConversation' })
  @ApiResponse({
    ...{ status: 200, description: 'With what others wrote meanwhile' },
    standardSchema: ConversationPage,
  })
  @Failure()
  async answer(
    @IdempotencyKey() key: string,
    @Staff() person: Person,
    @Param('id') id: string,
    @Body({ schema: Answer }) { text, seen }: Answer,
  ): Promise<ConversationPage> {
    await this.#find(id);
    // The words are erased with their time, so the request keeps only their hash.
    const words = createHash('sha256').update(text).digest('hex');
    await once(
      this.#database,
      { key, staffId: person.id, asked: { conversation: id, words } },
      async (trx) => {
        await writeMessage(trx, id, { side: 'staff', id: person.id }, { key, text });
        const missed = await trx
          .selectFrom('messages')
          .select('made_at')
          .where('conversation_id', '=', id)
          .where('writer', '<>', 'staff')
          .where('number', '>', seen)
          .orderBy('number')
          .limit(1)
          .executeTakeFirst();
        if (missed) {
          await trx
            .updateTable('conversations')
            .set({ waits_since: missed.made_at })
            .where('id', '=', id)
            .execute();
        }
        return {};
      },
    );
    return this.#page(id, person.id);
  }

  /** A POST, because every look writes a line into the log (AC-3). */
  @Post('alarms/:id/chat')
  @HttpCode(200)
  @StaffOnly('followAlarms')
  @OneRide()
  @ApiOperation({ operationId: 'readAlarmChat', description: 'Writes a line in the log, each time.' })
  @ApiResponse({ status: 200, description: 'What the two wrote to each other', standardSchema: AlarmChat })
  @Failure()
  async alarmChat(
    @IdempotencyKey() key: string,
    @Staff() person: Person,
    @Param('id') id: string,
  ): Promise<AlarmChat> {
    const alarm = Id.safeParse(id).success
      ? await this.#database
          .selectFrom('alarms')
          .select(['ride_id', 'captain_id'])
          .where('id', '=', id)
          .executeTakeFirst()
      : undefined;
    const rideId = alarm?.ride_id;
    if (!rideId) throw noAlarm();
    // With the captain of the alarm. The ride may have another one by now.
    const conversation = await this.#database
      .selectFrom('conversations')
      .select(['id', 'last_number'])
      .where('ride_id', '=', rideId)
      .where('captain_id', '=', alarm.captain_id)
      .executeTakeFirst();
    // A repeat of this request shows no more than the look that stands in the log.
    const { upTo } = await once(
      this.#database,
      { key, staffId: person.id, asked: { alarmChat: id } },
      async (trx) => {
        const by = { staffId: person.id, channel: 'panel' } as const;
        await writeLog(trx, { action: 'ride_chat_read', subject: rideId, new: { alarm: id }, ...by });
        return { upTo: conversation?.last_number ?? 0 };
      },
    );
    const messages: AlarmChat['messages'] = [];
    for (let hasMore = conversation !== undefined, after = 0; conversation && hasMore && after < upTo; ) {
      const next = await messagesAfter(this.#database, conversation.id, after);
      for (const { number, writer, text, made_at } of next.rows) {
        if (number > upTo) break;
        messages.push({ number, by: writer as 'customer' | 'captain', text, sentAt: made_at.toISOString() });
        after = number;
      }
      hasMore = next.hasMore;
    }
    return { messages };
  }

  async #find(id: string) {
    const row = Id.safeParse(id).success
      ? await people(this.#database).where('c.id', '=', id).executeTakeFirst()
      : undefined;
    if (!row) throw new ProblemError(404, 'not_found', 'There is no such conversation');
    return row;
  }

  async #page(id: string, me: string, before?: number): Promise<ConversationPage> {
    const row = await this.#find(id);
    const last = await this.#database
      .selectFrom('messages as m')
      .leftJoin('staff as s', (join) => join.onRef('s.id', '=', 'm.writer_id').on('m.writer', '=', 'staff'))
      .select(['m.number', 'm.writer', 'm.writer_id', 'm.text', 'm.made_at', 's.name'])
      .where('m.conversation_id', '=', id)
      .$if(before !== undefined, (query) => query.where('m.number', '<', before as number))
      .orderBy('m.number', 'desc')
      .limit(PAGE + 1)
      .execute();
    return {
      ...{ id, now: row.now.toISOString() },
      side: row.customer_id ? 'customer' : 'captain',
      ...{ name: `${row.first_name} ${row.last_name}`, firstName: row.first_name },
      waitsSince: row.waits_since?.toISOString() ?? null,
      messages: last
        .slice(0, PAGE)
        .reverse()
        .map((message) => ({
          number: message.number,
          by: message.writer === 'staff' ? 'team' : 'person',
          name: message.writer === 'staff' ? message.name : null,
          isMe: message.writer_id === me,
          text: message.text,
          sentAt: message.made_at.toISOString(),
        })),
      hasOlder: last.length > PAGE,
    };
  }
}
