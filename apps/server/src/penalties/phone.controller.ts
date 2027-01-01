// «تعويضات عليك», objecting to one, and the word of a captain who was asked (F013, RIDE-42).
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
import { Bearer, ForPhones, personIn } from '../rides/person.ts';
import type { Trx } from '../rides/ride.ts';
import { Paragraph } from '../rides/shapes.ts';
import { type PhonePerson, whoAsksAboutARide } from '../writing/who.ts';
import { markRead, Owed, owedBy, Penalty, penaltyFor } from './shapes.ts';

const Words = z
  .object({ words: Paragraph(500).describe('1 to 500 characters. Shown as plain text everywhere.') })
  .meta({ id: 'PenaltyWords' });
type Words = z.infer<typeof Words>;
/** Requests keep only the hash of what people write, so that it can be erased where it stands. */
const hashOf = (words: string) => createHash('sha256').update(words).digest('hex');
const noPenalty = () => new ProblemError(404, 'not_found', 'There is no such penalty');

@Controller('v1')
export class PhonePenaltyController {
  readonly #database: Database;
  readonly #sessions: PhoneSessions;

  constructor(@Inject(Database) database: Database, @Inject(PhoneSessions) sessions: PhoneSessions) {
    this.#database = database;
    this.#sessions = sessions;
  }

  @Get('me/penalties')
  @ForPhones()
  @ApiOperation({ operationId: 'getMyPenalties' })
  @ApiResponse({ status: 200, description: 'The page «تعويضات عليك»', standardSchema: Owed })
  async mine(@Bearer() token: string | undefined): Promise<Owed> {
    return owedBy(this.#database, await personIn(this.#sessions, token, 'customer'));
  }

  @Get('penalties/:id')
  @ForPhones()
  @OneRide()
  @ApiOperation({ operationId: 'getPenalty', description: 'For both sides, also after its end.' })
  @ApiResponse({ status: 200, description: 'How it stands', standardSchema: Penalty })
  async one(@Bearer() token: string | undefined, @Param('id') id: string): Promise<Penalty> {
    return this.#penalty(idIn(id), await whoAsksAboutARide(this.#sessions, token));
  }

  @Post('penalties/:id/objection')
  @ForPhones()
  @OneRide()
  @ApiOperation({
    operationId: 'objectToPenalty',
    description:
      'Once, by the customer. Until a person has decided it is in no price. `penalty_closed` with `objected`, `collecting` while a running ride holds it, `paid`, `waived` or `lapsed`.',
  })
  @ApiResponse({ status: 201, description: 'The team looks at it', standardSchema: Penalty })
  async object(
    @IdempotencyKey() key: string,
    @Bearer() token: string | undefined,
    @Param('id') id: string,
    @Body({ schema: Words }) { words }: Words,
  ): Promise<Penalty> {
    const person = await whoAsksAboutARide(this.#sessions, token);
    const penaltyId = idIn(id);
    const request = { key, personId: person.id, asked: ['object', penaltyId, hashOf(words)] };
    await onceForPhone(this.#database, request, async (trx) => {
      if (person.side === 'captain') throw noPenalty();
      // An order comes before this or after it, and never beside it.
      await sql`select lock_customer(${person.id})`.execute(trx);
      await this.#penalty(penaltyId, person, trx);
      await trx
        .insertInto('penalty_objections')
        // The captain is the one of the penalty, which the database writes here.
        .values({ penalty_id: penaltyId, words, customer_id: person.id, captain_id: person.id })
        .execute();
      return { caseId: penaltyId };
    });
    return this.#penalty(penaltyId, person);
  }

  @Post('penalties/:id/answer')
  @HttpCode(200)
  @ForPhones()
  @OneRide()
  @ApiOperation({
    operationId: 'answerPenalty',
    description: 'Once, by the captain who was asked. `penalty_closed` with `answered`, `late` or `decided`.',
  })
  @ApiResponse({ status: 200, description: 'The team reads it', standardSchema: Penalty })
  async answer(
    @IdempotencyKey() key: string,
    @Bearer() token: string | undefined,
    @Param('id') id: string,
    @Body({ schema: Words }) { words }: Words,
  ): Promise<Penalty> {
    const person = await whoAsksAboutARide(this.#sessions, token);
    const penaltyId = idIn(id);
    const request = { key, personId: person.id, asked: ['answer penalty', penaltyId, hashOf(words)] };
    await onceForPhone(this.#database, request, async (trx) => {
      if (person.side === 'customer') throw noPenalty();
      const { objection } = await this.#penalty(penaltyId, person, trx);
      if (!objection) throw new ProblemError(409, 'transition_refused', 'Nobody has asked this captain');
      await trx
        .updateTable('penalty_objections')
        .set({ answer: words })
        .where('penalty_id', '=', penaltyId)
        .execute();
      return { caseId: penaltyId };
    });
    return this.#penalty(penaltyId, person);
  }

  @Post('penalties/:id/read')
  @HttpCode(200)
  @ForPhones()
  @OneRide()
  @ApiOperation({
    operationId: 'readPenalty',
    description: 'How it ended was seen, so the first page says no more about it.',
  })
  @ApiResponse({ status: 200, description: 'The same penalty', standardSchema: Penalty })
  async read(
    @IdempotencyKey() _key: string,
    @Bearer() token: string | undefined,
    @Param('id') id: string,
  ): Promise<Penalty> {
    const person = await whoAsksAboutARide(this.#sessions, token);
    const penalty = await this.#penalty(idIn(id), person);
    if (penalty.isNews) await markRead(this.#database, id, person.side);
    return penalty;
  }

  async #penalty(id: string, { side, id: personId }: PhonePerson, db: Database | Trx = this.#database) {
    const penalty = await penaltyFor(db, id, side, personId);
    if (!penalty) throw noPenalty();
    return penalty;
  }
}
