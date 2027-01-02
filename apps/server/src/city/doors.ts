// RIDE-44: where a big place is, and its doors. The page saves them together, because a door lies near its place.
import { Body, Controller, Inject, Param, Put } from '@nestjs/common';
import { ApiOperation, ApiParam, ApiResponse } from '@nestjs/swagger';
import { sql } from 'kysely';
import { z } from 'zod';
import { Database } from '../database/database.ts';
import { IdempotencyKey } from '../http/idempotency-key.ts';
import { once } from '../http/once.ts';
import { Problem, ProblemError } from '../http/problem.ts';
import { pointIn } from '../prices/price.ts';
import type { Point } from '../routes/routes.ts';
import { writeLog } from '../staff/audit-log.ts';
import { Staff, StaffOnly } from '../staff/gate.ts';
import type { Person } from '../staff/sessions.ts';
import { cityOf, landmarkToReview, Name, ReviewedLandmark } from './landmarks.ts';
import { CityPlace } from './place.ts';

const Where = { ...CityPlace.shape, isHidden: z.boolean() };
const DoorAnswer = z
  .union([
    z
      .object({ id: z.uuid(), ...z.object(Where).partial().shape })
      .refine(({ longitude, latitude }) => (longitude === undefined) === (latitude === undefined), {
        error: 'A point has both numbers',
      })
      .meta({ id: 'KnownDoor' }),
    z
      .object({
        name: Name.pipe(z.string().max(30)).describe('What people call it: «باب الإسعاف».'),
        ...Where,
      })
      .meta({ id: 'NewDoor' }),
  ])
  .meta({ id: 'DoorAnswer' });
const PlaceAndDoors = z.object({ place: CityPlace.optional(), doors: z.array(DoorAnswer).max(40) }).meta({
  id: 'PlaceAndDoors',
  description:
    'The first door that is not hidden is the main entrance. What is left out stays as it is, the place and half of a door too: somebody else may have changed it.',
});
type PlaceAndDoors = z.infer<typeof PlaceAndDoors>;

const MOST_DOORS = 8;
const FARTHEST_METRES = 500;
const wrong = (title: string, reason: string) =>
  new ProblemError(400, 'validation_failed', title, { reason });
const isSame = (one: Point, other: Point) =>
  one.longitude === other.longitude && one.latitude === other.latitude;

@Controller('v1/admin/places')
export class DoorController {
  readonly #database: Database;

  constructor(@Inject(Database) database: Database) {
    this.#database = database;
  }

  @Put(':id/doors')
  @StaffOnly('changePlaces')
  @ApiOperation({ operationId: 'saveDoors' })
  @ApiParam({ name: 'id', schema: { type: 'string', format: 'uuid' } })
  @ApiResponse({
    status: 200,
    description: 'As it is now. Rides that were ordered before keep their places.',
    standardSchema: ReviewedLandmark,
  })
  @ApiResponse({ status: 'default', description: 'Refused or failed', standardSchema: Problem })
  async save(
    @IdempotencyKey() key: string,
    @Staff() person: Person,
    @Param('id', { schema: z.uuid() }) id: string,
    @Body({ schema: PlaceAndDoors }) asked: PlaceAndDoors,
  ): Promise<ReviewedLandmark> {
    const { place, doors } = asked;
    return once(this.#database, { key, staffId: person.id, asked: { id, doors: asked } }, async (trx) => {
      // The same lock that every new door takes.
      await trx.selectFrom('landmarks').select('id').where('id', '=', id).forUpdate().execute();
      const before = await landmarkToReview(trx, id);
      if (!before) throw new ProblemError(404, 'not_found', 'There is no such place');
      const by = { subject: id, staffId: person.id, channel: 'panel' } as const;
      const { name, longitude, latitude } = before;
      if (place && !isSame(before, place)) {
        await trx
          .updateTable('landmarks')
          .set({ place: sql<string>`${pointIn(place)}::geography`, city: cityOf(place) })
          .where('id', '=', id)
          .execute();
        await writeLog(trx, {
          action: 'landmark_moved',
          ...{ old: { name, longitude, latitude }, new: { name, ...place }, ...by },
        });
      }
      const isLogged = (door: Point & { name: string; isHidden: boolean }) => ({
        ...{ name: `${door.name}، ${name}`, isHidden: door.isHidden },
        ...{ longitude: door.longitude, latitude: door.latitude },
      });
      // Hidden ones first, so that a new door may take the name of an old one.
      for (const door of [...doors].sort(
        (one, other) => Number(other.isHidden ?? false) - Number(one.isHidden ?? false),
      )) {
        if (!('id' in door)) continue;
        const old = before.doors.find((one) => one.id === door.id);
        if (!old) throw new ProblemError(404, 'not_found', 'There is no such door');
        const now = { ...old, ...door };
        if (isSame(old, now) && old.isHidden === now.isHidden) continue;
        this.#mustBeFree(before.doors, doors, now);
        const values = { place: sql<string>`${pointIn(now)}::geography`, is_hidden: now.isHidden };
        await trx.updateTable('landmark_doors').set(values).where('id', '=', door.id).execute();
        await writeLog(trx, {
          action: 'door_changed',
          ...{ old: isLogged(old), new: isLogged(now), ...by },
        });
      }
      for (const door of doors) {
        if ('id' in door) continue;
        this.#mustBeFree(before.doors, doors, door);
        await trx
          .insertInto('landmark_doors')
          .values({
            ...{ landmark_id: id, name: door.name, is_hidden: door.isHidden },
            place: sql<string>`${pointIn(door)}::geography`,
          })
          .execute();
        await writeLog(trx, { action: 'door_added', new: isLogged(door), ...by });
      }
      await this.#mustFit(trx, id);
      return (await landmarkToReview(trx, id)) as ReviewedLandmark;
    });
  }

  /** The unique index decides. This one is for the sentence. */
  #mustBeFree(
    known: ReviewedLandmark['doors'],
    asked: PlaceAndDoors['doors'],
    door: { name: string; isHidden: boolean },
  ): void {
    if (door.isHidden) return;
    const isHiddenNow = (id: string) =>
      asked.find((one) => 'id' in one && one.id === id)?.isHidden ??
      known.find((one) => one.id === id)?.isHidden;
    const there = known.filter(({ id, name }) => name === door.name && !isHiddenNow(id)).length;
    const added = asked.filter((one) => !('id' in one) && one.name === door.name && !one.isHidden).length;
    if (there + added > 1) throw wrong('Another door has this name', 'door_name_taken');
  }

  /** As the triggers of the database say it, which look again at the end. */
  async #mustFit(db: Pick<Database, 'selectFrom'>, id: string): Promise<void> {
    const { count, farthest } = await db
      .selectFrom('landmark_doors as d')
      .innerJoin('landmarks as l', 'l.id', 'd.landmark_id')
      .select([
        sql<number>`count(*)::int`.as('count'),
        sql<number | null>`max(st_distance(d.place, l.place))`.as('farthest'),
      ])
      .where('l.id', '=', id)
      .where('d.is_hidden', '=', false)
      .executeTakeFirstOrThrow();
    if ((farthest ?? 0) > FARTHEST_METRES) throw wrong('A door is too far from its place', 'door_too_far');
    if (count > MOST_DOORS) throw wrong('A place has up to eight doors', 'too_many_doors');
  }
}
