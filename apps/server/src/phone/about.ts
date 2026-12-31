// What a customer changes about themselves: name, photo, number, and the places they go to often (F001, F002).
import { Body, Controller, Delete, Get, HttpCode, Inject, Param, Post, Put, Res } from '@nestjs/common';
import { ApiOperation, ApiParam, ApiResponse } from '@nestjs/swagger';
import type { Response } from 'express';
import { type Kysely, sql } from 'kysely';
import { z } from 'zod';
import { typeOf } from '../captains/picture.ts';
import { Database } from '../database/database.ts';
import type { DB } from '../database/schema.generated.ts';
import { IdempotencyKey } from '../http/idempotency-key.ts';
import { ProblemError } from '../http/problem.ts';
import { onceForPhone } from '../rides/once.ts';
import { Bearer, ForPhones, personIn } from '../rides/person.ts';
import { notFound, placeOf } from '../rides/ride.ts';
import { NamedPlace, RidePlace, Words } from '../rides/shapes.ts';
import { Secrets } from '../staff/secrets.ts';
import { Codes } from './codes.ts';
import { Name } from './name.ts';
import { PhoneSessions, signedOut } from './sessions.ts';
import { BirthDate, Gender } from './sign-in.ts';
import { markOf, suspendAsBefore } from './suspended-numbers.ts';

/** Enough for everybody, and an end for somebody who would fill the database. */
const MOST_PLACES = 20;
const MOST_BYTES = 64 * 1024;

const PlaceKind = z.enum(['home', 'work', 'other']);
const SavedPlace = z
  .object({
    id: z.uuid(),
    kind: PlaceKind,
    name: z.string().nullable().describe('What the customer calls it. Null for home and work.'),
    place: RidePlace,
  })
  .meta({ id: 'SavedPlace' });
const About = z
  .object({
    firstName: z.string(),
    lastName: z.string(),
    number: z.string(),
    gender: Gender,
    birthDate: z.iso.date().nullable(),
    photo: z.string().nullable().describe('Another word with every photo. The picture is at `me/photo`.'),
    places: z.array(SavedPlace).describe('Home, work, and then the others in the order they were added.'),
  })
  .meta({ id: 'AboutMe' });
type About = z.infer<typeof About>;

const ChangedCustomer = z
  .object({ firstName: Name, lastName: Name, gender: Gender, birthDate: BirthDate.nullable() })
  .meta({ id: 'ChangedCustomer' });
type ChangedCustomer = z.infer<typeof ChangedCustomer>;
const NewPhoto = z
  .object({ picture: z.base64().max(Math.ceil(MOST_BYTES / 3) * 4) })
  .describe('JPEG or WebP of at most 64 KB, in Base64.')
  .meta({ id: 'NewPhoto' });
type NewPhoto = z.infer<typeof NewPhoto>;
const NewNumber = z
  .object({ number: z.string().max(20), code: z.string().regex(/^\d{6}$/) })
  .describe('The code comes from `POST /v1/sign-in/codes` for the new number.')
  .meta({ id: 'NewNumber' });
type NewNumber = z.infer<typeof NewNumber>;
const NewPlace = z
  .object({ kind: PlaceKind, name: Words(40).nullish(), place: NamedPlace })
  .refine(({ kind, name }) => (kind === 'other') === Boolean(name), 'Only a further place has a name')
  .meta({ id: 'NewSavedPlace' });
type NewPlace = z.infer<typeof NewPlace>;

const Answer = () =>
  ApiResponse({ status: 200, description: 'Everything about this customer', standardSchema: About });

async function aboutOf(db: Kysely<DB>, id: string): Promise<About> {
  const [row, places] = await Promise.all([
    db
      .selectFrom('customers as c')
      .leftJoin('customer_photos as p', 'p.customer_id', 'c.id')
      .select(['c.first_name', 'c.last_name', 'c.number', 'c.gender', 'p.version'])
      .select(sql<string | null>`c.birth_date::text`.as('birth_date'))
      .where('c.id', '=', id)
      .executeTakeFirstOrThrow(),
    db
      .selectFrom('saved_places')
      .select(['id', 'kind', 'name', 'place_name', placeOf('place').$notNull().as('place')])
      .where('customer_id', '=', id)
      .orderBy(sql`array_position(array['home', 'work', 'other'], kind)`)
      .orderBy('id')
      .execute(),
  ]);
  // Deleted since this request was let in.
  if (!row.number) throw signedOut('account_deleted');
  return {
    firstName: row.first_name,
    lastName: row.last_name,
    number: row.number,
    gender: row.gender as About['gender'],
    birthDate: row.birth_date,
    photo: row.version,
    places: places.map(({ id, kind, name, place, place_name }) => ({
      ...{ id, name, kind: kind as z.infer<typeof PlaceKind> },
      place: { ...place, name: place_name },
    })),
  };
}

@Controller('v1/me')
export class AboutController {
  readonly #database: Database;
  readonly #sessions: PhoneSessions;
  readonly #codes: Codes;
  readonly #secrets: Secrets;

  constructor(
    @Inject(Database) database: Database,
    @Inject(PhoneSessions) sessions: PhoneSessions,
    @Inject(Codes) codes: Codes,
    @Inject(Secrets) secrets: Secrets,
  ) {
    this.#database = database;
    this.#sessions = sessions;
    this.#codes = codes;
    this.#secrets = secrets;
  }

  @Get('about')
  @ForPhones()
  @ApiOperation({ operationId: 'getAboutMe' })
  @Answer()
  async about(@Bearer() token: string | undefined): Promise<About> {
    return aboutOf(this.#database, await personIn(this.#sessions, token, 'customer'));
  }

  @Put()
  @ForPhones()
  @ApiOperation({ operationId: 'changeMe' })
  @Answer()
  change(
    @IdempotencyKey() key: string,
    @Bearer() token: string | undefined,
    @Body({ schema: ChangedCustomer }) changed: ChangedCustomer,
  ): Promise<About> {
    return this.#once(token, key, ['change me', changed], (db, id) =>
      db
        .updateTable('customers')
        .set({
          ...{ first_name: changed.firstName, last_name: changed.lastName },
          ...{ gender: changed.gender, birth_date: changed.birthDate },
        })
        .where('id', '=', id)
        .execute(),
    );
  }

  @Get('photo')
  @ForPhones()
  @ApiOperation({ operationId: 'getMyPhoto' })
  @ApiResponse({
    ...{ status: 200, description: 'The photo of this customer' },
    content: {
      'image/jpeg': { schema: { type: 'string', format: 'binary' } },
      'image/webp': { schema: { type: 'string', format: 'binary' } },
    },
  })
  async photo(@Bearer() token: string | undefined, @Res() response: Response): Promise<void> {
    const id = await personIn(this.#sessions, token, 'customer');
    const photo = await this.#database
      .selectFrom('customer_photos')
      .select('picture')
      .where('customer_id', '=', id)
      .executeTakeFirst();
    if (!photo) throw notFound();
    response.type(typeOf(photo.picture) ?? 'image/webp').setHeader('Cache-Control', 'private, no-cache');
    response.send(photo.picture);
  }

  @Put('photo')
  @ForPhones()
  @ApiOperation({ operationId: 'changeMyPhoto' })
  @Answer()
  changePhoto(
    @IdempotencyKey() key: string,
    @Bearer() token: string | undefined,
    @Body({ schema: NewPhoto }) { picture: written }: NewPhoto,
  ): Promise<About> {
    const picture = Buffer.from(written, 'base64');
    if (!typeOf(picture) || picture.length > MOST_BYTES) {
      throw new ProblemError(400, 'validation_failed', 'This is not a small JPEG or WebP picture');
    }
    return this.#once(token, key, ['change my photo', written], (db, customer_id) =>
      db
        .insertInto('customer_photos')
        .values({ customer_id, picture })
        .onConflict((conflict) =>
          conflict.column('customer_id').doUpdateSet({ picture, version: sql`uuidv7()` }),
        )
        .execute(),
    );
  }

  @Delete('photo')
  @HttpCode(200)
  @ForPhones()
  @ApiOperation({ operationId: 'deleteMyPhoto' })
  @Answer()
  deletePhoto(@IdempotencyKey() key: string, @Bearer() token: string | undefined): Promise<About> {
    return this.#once(token, key, ['delete my photo'], (db, id) =>
      db.deleteFrom('customer_photos').where('customer_id', '=', id).execute(),
    );
  }

  /** With the code that was sent to the new number: nobody can write down the one of somebody else. */
  @Put('phone')
  @ForPhones()
  @ApiOperation({ operationId: 'changeMyNumber' })
  @Answer()
  async changeNumber(
    @IdempotencyKey() key: string,
    @Bearer() token: string | undefined,
    @Body({ schema: NewNumber }) { number, code }: NewNumber,
  ): Promise<About> {
    const id = await personIn(this.#sessions, token, 'customer');
    await this.#codes.take({ number, app: 'customer', code }, key, async (db, { isRepeat }) => {
      // Meanwhile it may have been changed again, and the later wish counts.
      if (isRepeat) return;
      const whose = await db
        .selectFrom('customers')
        .select('id')
        .where('number', '=', number)
        .executeTakeFirst();
      if (whose && whose.id !== id) {
        throw new ProblemError(409, 'number_taken', 'Another customer has this number');
      }
      // Before the row, like an order and a deletion.
      await sql`select lock_customer(${id})`.execute(db);
      const before = await db
        .selectFrom('customers')
        .select('number')
        .where('id', '=', id)
        .executeTakeFirst();
      if (before?.number && before.number !== number) {
        // Somebody suspended stays so with the old number, too.
        const mark = markOf(this.#secrets, before.number);
        await sql`select keep_the_suspended_number(${id}, ${mark})`.execute(db);
      }
      await db.updateTable('customers').set({ number }).where('id', '=', id).execute();
      // Or somebody who was suspended and left would sign up with another number and change back (D-079).
      await suspendAsBefore(db, this.#secrets, id, number);
    });
    return aboutOf(this.#database, id);
  }

  @Post('places')
  @HttpCode(200)
  @ForPhones()
  @ApiOperation({ operationId: 'savePlace', description: 'A new home takes the place of the old one.' })
  @Answer()
  savePlace(
    @IdempotencyKey() key: string,
    @Bearer() token: string | undefined,
    @Body({ schema: NewPlace }) asked: NewPlace,
  ): Promise<About> {
    const { kind, name, place } = asked;
    return this.#once(token, key, ['save place', asked], async (db, customer_id) => {
      // One after the other: two phones cannot both be the last that fits, or both save a home.
      await db.selectFrom('customers').select('id').where('id', '=', customer_id).forNoKeyUpdate().execute();
      const mine = db.selectFrom('saved_places').where('customer_id', '=', customer_id);
      if (kind !== 'other') {
        await db
          .deleteFrom('saved_places')
          .where('customer_id', '=', customer_id)
          .where('kind', '=', kind)
          .execute();
      }
      const { count } = await mine
        .select((eb) => eb.fn.countAll<string>().as('count'))
        .executeTakeFirstOrThrow();
      if (Number(count) >= MOST_PLACES) {
        throw new ProblemError(400, 'validation_failed', 'There is no room for another place', {
          reason: 'too_many_places',
        });
      }
      await db
        .insertInto('saved_places')
        .values({
          ...{ customer_id, kind, name: name ?? null, place_name: place.name ?? null },
          place: sql`st_setsrid(st_makepoint(${place.longitude}, ${place.latitude}), 4326)::geography`,
        })
        .execute();
    });
  }

  @Delete('places/:id')
  @HttpCode(200)
  @ForPhones()
  @ApiParam({ name: 'id', schema: { type: 'string', format: 'uuid' } })
  @ApiOperation({ operationId: 'deletePlace', description: 'Also when it is gone already.' })
  @Answer()
  deletePlace(
    @IdempotencyKey() key: string,
    @Bearer() token: string | undefined,
    @Param('id') placeId: string,
  ): Promise<About> {
    if (!z.uuid().safeParse(placeId).success) throw notFound();
    return this.#once(token, key, ['delete place', placeId], (db, id) =>
      db.deleteFrom('saved_places').where('id', '=', placeId).where('customer_id', '=', id).execute(),
    );
  }

  /** INV-11: once, and then what is there now. */
  async #once(
    token: string | undefined,
    key: string,
    asked: unknown[],
    work: (db: Kysely<DB>, customerId: string) => Promise<unknown>,
  ): Promise<About> {
    const personId = await personIn(this.#sessions, token, 'customer');
    await onceForPhone(this.#database, { key, personId, asked }, async (db) => {
      await work(db, personId);
      return {};
    });
    return aboutOf(this.#database, personId);
  }
}
