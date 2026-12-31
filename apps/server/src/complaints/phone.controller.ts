// What people say about a ride that is over: a complaint, their side of one, and something that was forgotten (F016, F079).
import { createHash } from 'node:crypto';
import { Body, Controller, Get, HttpCode, Inject, Param, Post } from '@nestjs/common';
import { ApiOperation, ApiResponse } from '@nestjs/swagger';
import { sql } from 'kysely';
import { z } from 'zod';
import { Database } from '../database/database.ts';
import { IdempotencyKey } from '../http/idempotency-key.ts';
import { ProblemError } from '../http/problem.ts';
import { PhoneSessions } from '../phone/sessions.ts';
import { idIn, OneRide } from '../rides/customer.controller.ts';
import { onceForPhone } from '../rides/once.ts';
import { Bearer, ForPhones } from '../rides/person.ts';
import { notFound, type Trx } from '../rides/ride.ts';
import { Paragraph } from '../rides/shapes.ts';
import { type PhonePerson, whoAsksAboutARide } from '../writing/who.ts';
import {
  CAPTAIN_KINDS,
  Complaint,
  ComplaintKind,
  CUSTOMER_KINDS,
  complaintFor,
  LostItem,
  lostItemOf,
} from './cases.ts';

const Words = Paragraph(500).describe('1 to 500 characters. Shown as plain text everywhere.');
const NewComplaint = z
  .object({
    kind: ComplaintKind,
    paid: z.int().min(0).max(100_000_00).optional().describe('With `paid_more` alone: what was paid in all.'),
    words: Words.optional().describe('Needed with every kind but `paid_more`.'),
  })
  .refine(
    ({ kind, paid }) => (kind === 'paid_more') === (paid !== undefined),
    'An amount goes with paid_more',
  )
  .refine(({ kind, words }) => kind === 'paid_more' || words !== undefined, 'What happened?')
  .meta({ id: 'NewComplaint' });
type NewComplaint = z.infer<typeof NewComplaint>;
const OwnWords = z.object({ words: Words }).meta({ id: 'OwnWords' });
type OwnWords = z.infer<typeof OwnWords>;
const NewLostItem = z.object({ words: Paragraph(200) }).meta({ id: 'NewLostItem' });
type NewLostItem = z.infer<typeof NewLostItem>;
const Found = z.object({ found: z.boolean() }).meta({ id: 'FoundLostItem' });
type Found = z.infer<typeof Found>;

/** Requests keep only the hash of what people write, so that it can be erased where it stands. */
const hashOf = (words: string | undefined) =>
  words === undefined ? null : createHash('sha256').update(words).digest('hex');

@Controller('v1')
export class PhoneCaseController {
  readonly #database: Database;
  readonly #sessions: PhoneSessions;

  constructor(@Inject(Database) database: Database, @Inject(PhoneSessions) sessions: PhoneSessions) {
    this.#database = database;
    this.#sessions = sessions;
  }

  @Post('rides/:id/complaint')
  @ForPhones()
  @OneRide()
  @ApiOperation({
    operationId: 'complain',
    description:
      'One of each side. `complaint_exists`, `complaint_closed` with the reason `late`, `no_captain` or `under_way`, and `amount_not_allowed` with `not_above_due` or `whole_tens`.',
  })
  @ApiResponse({ status: 201, description: 'It waits for the team', standardSchema: Complaint })
  async complain(
    @IdempotencyKey() key: string,
    @Bearer() token: string | undefined,
    @Param('id') id: string,
    @Body({ schema: NewComplaint }) { kind, paid, words }: NewComplaint,
  ): Promise<Complaint> {
    const person = await whoAsksAboutARide(this.#sessions, token);
    const { id: personId, side } = person;
    const rideId = idIn(id);
    const own: readonly string[] = side === 'customer' ? CUSTOMER_KINDS : CAPTAIN_KINDS;
    if (!own.includes(kind)) {
      throw new ProblemError(400, 'validation_failed', 'kind: this one belongs to the other side');
    }
    const request = { key, personId, asked: ['complaint', rideId, kind, paid ?? null, hashOf(words)] };
    const { caseId } = await onceForPhone(this.#database, request, async (trx) => {
      const people = await peopleOf(trx, rideId, person);
      const { id: made } = await trx
        .insertInto('complaints')
        .values({ ride_id: rideId, side, ...people, kind, said: paid ?? null, words: words ?? null })
        .returning('id')
        .executeTakeFirstOrThrow();
      return { caseId: made };
    });
    return this.#complaint(caseId as string, person);
  }

  @Get('complaints/:id')
  @ForPhones()
  @OneRide()
  @ApiOperation({
    operationId: 'getComplaint',
    description: 'For the other side only once it was asked or the complaint was decided.',
  })
  @ApiResponse({ status: 200, description: 'How it stands', standardSchema: Complaint })
  async one(@Bearer() token: string | undefined, @Param('id') id: string): Promise<Complaint> {
    return this.#complaint(idIn(id), await whoAsksAboutARide(this.#sessions, token));
  }

  @Post('complaints/:id/answer')
  @HttpCode(200)
  @ForPhones()
  @OneRide()
  @ApiOperation({
    operationId: 'answerComplaint',
    description: 'Once, by the side that was asked. `complaint_closed` with `answered`, `late` or `decided`.',
  })
  @ApiResponse({ status: 200, description: 'The team reads it', standardSchema: Complaint })
  async answer(
    @IdempotencyKey() key: string,
    @Bearer() token: string | undefined,
    @Param('id') id: string,
    @Body({ schema: OwnWords }) { words }: OwnWords,
  ): Promise<Complaint> {
    const person = await whoAsksAboutARide(this.#sessions, token);
    const complaintId = idIn(id);
    const request = { key, personId: person.id, asked: ['answer', complaintId, hashOf(words)] };
    await onceForPhone(this.#database, request, async (trx) => {
      const complaint = await this.#complaint(complaintId, person, trx);
      if (complaint.isMine) {
        throw new ProblemError(409, 'transition_refused', 'The other side is asked about this one');
      }
      await trx.updateTable('complaints').set({ answer: words }).where('id', '=', complaintId).execute();
      return { caseId: complaintId };
    });
    return this.#complaint(complaintId, person);
  }

  @Post('complaints/:id/read')
  @HttpCode(200)
  @ForPhones()
  @OneRide()
  @ApiOperation({
    operationId: 'readComplaint',
    description: 'The decision was seen, so the first page says no more about it.',
  })
  @ApiResponse({ status: 200, description: 'The same complaint', standardSchema: Complaint })
  async read(
    @IdempotencyKey() _key: string,
    @Bearer() token: string | undefined,
    @Param('id') id: string,
  ): Promise<Complaint> {
    const person = await whoAsksAboutARide(this.#sessions, token);
    const complaint = await this.#complaint(idIn(id), person);
    if (complaint.state === 'closed') {
      const mark = `${person.side}_read_at` as const;
      await this.#database
        .updateTable('complaints')
        .set({ [mark]: sql`clock_timestamp()` })
        .where('id', '=', id)
        .where(sql<boolean>`has_news(id, ${sql.ref(mark)})`)
        .execute();
    }
    return complaint;
  }

  @Post('warnings/:id/read')
  @HttpCode(204)
  @ForPhones()
  @OneRide()
  @ApiOperation({
    operationId: 'readWarning',
    description: '«قرأته». Until then it stands on the first page.',
  })
  @ApiResponse({ status: 204, description: 'It does not come again' })
  async readWarning(
    @IdempotencyKey() _key: string,
    @Bearer() token: string | undefined,
    @Param('id') id: string,
  ): Promise<void> {
    const person = await whoAsksAboutARide(this.#sessions, token);
    const found =
      person.side === 'captain' &&
      (await this.#database
        .selectFrom('warnings')
        .select('id')
        .where('id', '=', idIn(id))
        .where('captain_id', '=', person.id)
        .executeTakeFirst());
    if (!found) throw notFound();
    await this.#database
      .updateTable('warnings')
      .set({ read_at: sql`clock_timestamp()` })
      .where('id', '=', id)
      .where('read_at', 'is', null)
      .execute();
  }

  @Post('rides/:id/lost-item')
  @ForPhones()
  @OneRide()
  @ApiOperation({
    operationId: 'askForLostItem',
    description:
      'Reaches the captain at once. One at a time, and on the same rides as a complaint, with the same refusals.',
  })
  @ApiResponse({ status: 201, description: 'The captain is asked', standardSchema: LostItem })
  async lose(
    @IdempotencyKey() key: string,
    @Bearer() token: string | undefined,
    @Param('id') id: string,
    @Body({ schema: NewLostItem }) { words }: NewLostItem,
  ): Promise<LostItem> {
    const person = await whoAsksAboutARide(this.#sessions, token);
    if (person.side === 'captain') throw notFound();
    const rideId = idIn(id);
    const request = { key, personId: person.id, asked: ['lost', rideId, hashOf(words)] };
    const { caseId } = await onceForPhone(this.#database, request, async (trx) => {
      const { id: made } = await trx
        .insertInto('lost_items')
        .values({ ride_id: rideId, ...(await peopleOf(trx, rideId, person)), words })
        .returning('id')
        .executeTakeFirstOrThrow();
      return { caseId: made };
    });
    return this.#item(caseId as string, person);
  }

  @Post('lost-items/:id/answer')
  @HttpCode(200)
  @ForPhones()
  @OneRide()
  @ApiOperation({ operationId: 'answerLostItem', description: 'Once, by the captain of the ride.' })
  @ApiResponse({ status: 200, description: 'The customer reads it', standardSchema: LostItem })
  async found(
    @IdempotencyKey() key: string,
    @Bearer() token: string | undefined,
    @Param('id') id: string,
    @Body({ schema: Found }) { found }: Found,
  ): Promise<LostItem> {
    const person = await whoAsksAboutARide(this.#sessions, token);
    if (person.side === 'customer') throw notFound();
    const itemId = idIn(id);
    await this.#item(itemId, person);
    const request = { key, personId: person.id, asked: ['found', itemId, found] };
    await onceForPhone(this.#database, request, async (trx) => {
      await trx.updateTable('lost_items').set({ is_found: found }).where('id', '=', itemId).execute();
      return { caseId: itemId };
    });
    return this.#item(itemId, person);
  }

  async #complaint(id: string, { side, id: personId }: PhonePerson, db: Database | Trx = this.#database) {
    const complaint = await complaintFor(db, id, side, personId);
    if (!complaint) throw new ProblemError(404, 'not_found', 'There is no such complaint');
    return complaint;
  }
  async #item(id: string, { side, id: personId }: PhonePerson) {
    const item = await lostItemOf(this.#database, id, side, personId);
    if (!item) throw new ProblemError(404, 'not_found', 'Nobody asked for this');
    return item;
  }
}

/** The two of this ride, if whoever asks is one of them. A ride that nobody accepted belongs to its customer alone. */
async function peopleOf(trx: Trx, rideId: string, { side, id }: PhonePerson) {
  const ride = await trx
    .selectFrom('rides')
    .select(['customer_id', sql<string | null>`last_captain_of(id)`.as('captain_id')])
    .where('id', '=', rideId)
    .executeTakeFirst();
  if (!ride || ride[`${side}_id`] !== id) throw notFound();
  // Without a captain the database refuses it, and says why.
  return { customer_id: ride.customer_id, captain_id: ride.captain_id as string };
}
