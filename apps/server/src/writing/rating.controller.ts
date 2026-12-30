// After the ride each side rates the other, once (F016, F046). What was given goes back only to whoever gave it.
import { Body, Controller, Get, HttpCode, Inject, Param, Post } from '@nestjs/common';
import { ApiOperation, ApiResponse } from '@nestjs/swagger';
import { sql } from 'kysely';
import { z } from 'zod';
import { Database } from '../database/database.ts';
import { asProblem } from '../database/refusal.ts';
import { IdempotencyKey } from '../http/idempotency-key.ts';
import { ProblemError } from '../http/problem.ts';
import { PhoneSessions } from '../phone/sessions.ts';
import { idIn, OneRide } from '../rides/customer.controller.ts';
import { onceForPhone } from '../rides/once.ts';
import { Bearer, ForPhones, personIn } from '../rides/person.ts';
import { notFound } from '../rides/ride.ts';
import { CAPTAIN_TAGS, CUSTOMER_TAGS, GivenRating, RatingTag } from '../rides/shapes.ts';
import { numbersNow } from '../settings/settings.ts';
import { whoAsksAboutARide } from './who.ts';

const NewRating = GivenRating.refine(({ tags }) => new Set(tags).size === tags.length, 'Each tag once').meta({
  id: 'NewRating',
});
type NewRating = z.infer<typeof NewRating>;

const OwnRating = z
  .object({
    average: z
      .number()
      .nullable()
      .describe('Of the last ratings, with one decimal. Null while there are too few.'),
    tags: z
      .array(z.object({ tag: RatingTag, count: z.int() }).meta({ id: 'CountedTag' }))
      .describe('What was said, the most frequent first. Never by whom.'),
    count: z.int().describe('How many there were at midnight. Those of today stand nowhere.'),
    covers: z.int().describe('An average covers so many of the last ratings.'),
    shownFrom: z.int().describe('So many are needed for an average.'),
    perChange: z.int().describe('So many new ones change it, at the next midnight.'),
  })
  .meta({ id: 'OwnRating' });
type OwnRating = z.infer<typeof OwnRating>;

@Controller('v1')
export class RatingController {
  readonly #database: Database;
  readonly #sessions: PhoneSessions;

  constructor(@Inject(Database) database: Database, @Inject(PhoneSessions) sessions: PhoneSessions) {
    this.#database = database;
    this.#sessions = sessions;
  }

  @Post('rides/:id/rating')
  @HttpCode(200)
  @ForPhones()
  @OneRide()
  @ApiOperation({
    operationId: 'rateRide',
    description:
      'Once per side, and never changed. `rating_closed` with the reason `given` or `too_late`. The tags of the other side are refused.',
  })
  @ApiResponse({ status: 200, description: 'What was given', standardSchema: GivenRating })
  async rate(
    @IdempotencyKey() key: string,
    @Bearer() token: string | undefined,
    @Param('id') id: string,
    @Body({ schema: NewRating }) { stars, tags }: NewRating,
  ): Promise<NewRating> {
    const { id: personId, side } = await whoAsksAboutARide(this.#sessions, token);
    const rideId = idIn(id);
    const own: readonly string[] = side === 'customer' ? CUSTOMER_TAGS : CAPTAIN_TAGS;
    if (!tags.every((tag) => own.includes(tag))) {
      throw new ProblemError(400, 'validation_failed', 'tags: these belong to the other side');
    }
    const request = { key, personId, asked: ['rating', rideId, stars, tags] };
    await onceForPhone(this.#database, request, async (trx) => {
      // The lock of the ride puts two different ratings of one side behind each other.
      const ride = await trx
        .selectFrom('rides')
        .select(['customer_id', 'captain_id', 'state', sql<Date | null>`can_be_rated_until(id)`.as('until')])
        .select(sql<Date>`clock_timestamp()`.as('now'))
        .where('id', '=', rideId)
        .where(side === 'customer' ? 'customer_id' : 'captain_id', '=', personId)
        .forUpdate()
        .executeTakeFirst();
      if (!ride?.captain_id) throw notFound();
      const given = await trx
        .selectFrom('ratings')
        .select('stars')
        .where('ride_id', '=', rideId)
        .where('side', '=', side)
        .executeTakeFirst();
      const closed = (reason: string) =>
        new ProblemError(409, 'rating_closed', 'This ride cannot be rated any more', { reason });
      if (given) throw closed('given');
      if (ride.state === 'completed' && ride.until && ride.until <= ride.now) throw closed('too_late');
      const people = { customer_id: ride.customer_id, captain_id: ride.captain_id };
      await trx
        .insertInto('ratings')
        .values({ ride_id: rideId, side, ...people, stars, tags })
        .execute()
        .catch((error: unknown) => {
          throw asProblem(error);
        });
      return { rideId };
    });
    return { stars, tags };
  }

  @Get('captain/rating')
  @ForPhones()
  @ApiOperation({
    operationId: 'getCaptainRating',
    description: 'Moves at midnight in Syria and never between.',
  })
  @ApiResponse({ status: 200, description: 'What customers say together', standardSchema: OwnRating })
  async mine(@Bearer() token: string | undefined): Promise<OwnRating> {
    const captainId = await personIn(this.#sessions, token, 'captain');
    const [row, numbers] = await Promise.all([
      this.#database
        .selectFrom('rating_averages')
        .select(['tags', 'counted', sql<number | null>`average::float8`.as('average')])
        .where('person_id', '=', captainId)
        .executeTakeFirst(),
      numbersNow(this.#database, 'ratingsForAverage', 'ratingsShownFrom', 'ratingsPerChange'),
    ]);
    return {
      average: row?.average ?? null,
      tags: (row?.tags ?? []) as OwnRating['tags'],
      count: row?.counted ?? 0,
      covers: numbers.ratingsForAverage,
      shownFrom: numbers.ratingsShownFrom,
      perChange: numbers.ratingsPerChange,
    };
  }
}
