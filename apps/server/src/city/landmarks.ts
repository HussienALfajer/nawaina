import { Body, Controller, Get, Inject, Param, Post, Put, Res } from '@nestjs/common';
import { ApiOperation, ApiParam, ApiResponse } from '@nestjs/swagger';
import type { Response } from 'express';
import { type Kysely, sql } from 'kysely';
import { z } from 'zod';
import { Database } from '../database/database.ts';
import type { DB } from '../database/schema.generated.ts';
import { IdempotencyKey } from '../http/idempotency-key.ts';
import { once } from '../http/once.ts';
import { Problem, ProblemError } from '../http/problem.ts';
import { CITY } from '../prices/price.ts';
import { writeLog } from '../staff/audit-log.ts';
import { Staff, StaffOnly } from '../staff/gate.ts';
import type { Person } from '../staff/sessions.ts';
import { CityPlace } from './place.ts';

/** What packages/brand has a picture for, and the database allows. */
const TYPES = [
  ...(['bus_station', 'airport', 'landmark', 'public_office', 'university', 'school', 'hospital'] as const),
  ...([
    'pharmacy',
    'mosque',
    'church',
    'park',
    'market',
    'restaurant',
    'hotel',
    'street',
    'unknown',
  ] as const),
] as const;
const Name = z
  .string()
  .max(200)
  .transform((name) => name.replace(/\s+/g, ' ').trim())
  .pipe(z.string().min(1).max(80));
const Words = {
  name: Name,
  nicknames: z.array(Name).max(10).describe('Other names that people search for.'),
  type: z.enum(TYPES),
};

const Landmark = z
  .object({
    id: z.uuid(),
    name: z.string(),
    nicknames: z.array(z.string()),
    type: z.string().describe('Show an unknown one with the pin: more are added later.'),
    ...CityPlace.shape,
  })
  .meta({ id: 'Landmark' });
const Landmarks = z.object({ landmarks: z.array(Landmark) }).meta({ id: 'Landmarks' });
type Landmarks = z.infer<typeof Landmarks>;
const ReviewedLandmark = Landmark.extend({
  state: z.enum(['to_review', 'shown', 'hidden']),
}).meta({ id: 'ReviewedLandmark' });
type ReviewedLandmark = z.infer<typeof ReviewedLandmark>;
const ReviewedLandmarks = z
  .object({ landmarks: z.array(ReviewedLandmark).describe('In the order of the review.') })
  .meta({ id: 'ReviewedLandmarks' });
type ReviewedLandmarks = z.infer<typeof ReviewedLandmarks>;
const LandmarkAnswer = z
  .object({ ...z.object(Words).partial().shape, state: z.enum(['shown', 'hidden']) })
  .meta({ id: 'LandmarkAnswer' });
type LandmarkAnswer = z.infer<typeof LandmarkAnswer>;
const NewLandmark = z.object({ ...Words, ...CityPlace.shape }).meta({ id: 'NewLandmark' });
type NewLandmark = z.infer<typeof NewLandmark>;
const Id = z.uuid();

const Failure = () =>
  ApiResponse({ status: 'default', description: 'Refused or failed', standardSchema: Problem });

const select = (db: Kysely<DB>) =>
  db
    .selectFrom('landmarks')
    .select(['id', 'name', 'nicknames', 'type'])
    .select([
      sql<ReviewedLandmark['state']>`state`.as('state'),
      sql<number>`st_x(place::geometry)`.as('longitude'),
      sql<number>`st_y(place::geometry)`.as('latitude'),
    ])
    .where('city', '=', CITY)
    .orderBy('number');

/** What the customer app searches in, saved on the phone. */
@Controller('v1/landmarks')
export class LandmarkController {
  readonly #database: Database;

  constructor(@Inject(Database) database: Database) {
    this.#database = database;
  }

  @Get()
  @ApiOperation({ operationId: 'readLandmarks' })
  @ApiResponse({ status: 200, description: 'Every place that somebody approved', standardSchema: Landmarks })
  @Failure()
  async read(@Res({ passthrough: true }) response: Response): Promise<Landmarks> {
    // The phone keeps the list and asks whether it changed. Express answers 304 by its ETag.
    response.setHeader('Cache-Control', 'no-cache');
    const all = await select(this.#database).where('state', '=', 'shown').execute();
    return { landmarks: all.map(({ state: _, ...landmark }) => landmark) };
  }
}

@Controller('v1/admin/landmarks')
export class LandmarkReviewController {
  readonly #database: Database;

  constructor(@Inject(Database) database: Database) {
    this.#database = database;
  }

  @Get()
  @StaffOnly('changePlaces')
  @ApiOperation({ operationId: 'reviewLandmarks' })
  @ApiResponse({ status: 200, description: 'All of them', standardSchema: ReviewedLandmarks })
  @Failure()
  async read(): Promise<ReviewedLandmarks> {
    return { landmarks: await select(this.#database).execute() };
  }

  @Post()
  @StaffOnly('changePlaces')
  @ApiOperation({ operationId: 'addLandmark' })
  @ApiResponse({ status: 201, description: 'It is shown at once', standardSchema: ReviewedLandmark })
  @Failure()
  async add(
    @IdempotencyKey() key: string,
    @Staff() person: Person,
    @Body({ schema: NewLandmark }) asked: NewLandmark,
  ): Promise<ReviewedLandmark> {
    const { name, nicknames, type, longitude, latitude } = asked;
    return once(this.#database, { key, staffId: person.id, asked: { landmark: asked } }, async (trx) => {
      const { id } = await trx
        .insertInto('landmarks')
        .values({
          ...{ city: CITY, name, nicknames, type, state: 'shown' },
          place: sql<string>`st_setsrid(st_makepoint(${longitude}, ${latitude}), 4326)::geography`,
        })
        .returning('id')
        .executeTakeFirstOrThrow();
      const by = { staffId: person.id, channel: 'panel' } as const;
      const added = { name, nicknames, type, state: 'shown' };
      await writeLog(trx, { action: 'landmark_added', subject: id, new: added, ...by });
      return { id, ...asked, state: 'shown' };
    });
  }

  /**
   * One answer about one place. What it leaves out stays: whoever only says «صحيح» must not bring back
   * a name that somebody else has changed meanwhile.
   */
  @Put(':id')
  @StaffOnly('changePlaces')
  @ApiOperation({ operationId: 'answerLandmark' })
  @ApiParam({ name: 'id', schema: { type: 'string', format: 'uuid' } })
  @ApiResponse({ status: 200, description: 'As it is now', standardSchema: ReviewedLandmark })
  @Failure()
  async answer(
    @IdempotencyKey() key: string,
    @Staff() person: Person,
    @Param('id', { schema: Id }) id: string,
    @Body({ schema: LandmarkAnswer }) answer: LandmarkAnswer,
  ): Promise<ReviewedLandmark> {
    return once(this.#database, { key, staffId: person.id, asked: { id, answer } }, async (trx) => {
      // Two answers for one place wait for each other, so that the log has the value that was there.
      await trx.selectFrom('landmarks').select('id').where('id', '=', id).forUpdate().execute();
      const [before] = await select(trx).where('id', '=', id).execute();
      if (!before) throw new ProblemError(404, 'not_found', 'There is no such place');
      const { name, nicknames, type, state } = before;
      const old = { name, nicknames, type, state };
      const wanted = { ...old, ...answer };
      if (JSON.stringify(old) === JSON.stringify(wanted)) return before;
      await trx.updateTable('landmarks').set(wanted).where('id', '=', id).execute();
      const by = { staffId: person.id, channel: 'panel' } as const;
      await writeLog(trx, {
        action: actionOf(old, wanted),
        subject: id,
        old,
        new: wanted,
        ...by,
      });
      return { ...before, ...wanted };
    });
  }
}

type Said = { name: string; nicknames: string[]; type: string; state: string };
function actionOf(old: Said, answer: Said) {
  if (answer.state === 'hidden') return 'landmark_hidden';
  if (answer.name !== old.name) return 'landmark_renamed';
  if (answer.type !== old.type || answer.nicknames.join('\n') !== old.nicknames.join('\n')) {
    return 'landmark_changed';
  }
  return 'landmark_confirmed';
}
