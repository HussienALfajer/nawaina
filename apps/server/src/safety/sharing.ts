// «شارك رحلتك» (F009): a customer gives out an address, and whoever has it follows the car without an app. The server
// decides what each state shows, because the page is open to everybody who gets the address.
import { createHash, randomBytes } from 'node:crypto';
import { Controller, Get, Header, HttpCode, Inject, Injectable, Param, Post, Query } from '@nestjs/common';
import { ApiOperation, ApiQuery, ApiResponse } from '@nestjs/swagger';
import { sql } from 'kysely';
import { z } from 'zod';
import { CityPlace } from '../city/place.ts';
import { Database } from '../database/database.ts';
import { IdempotencyKey } from '../http/idempotency-key.ts';
import { Problem, ProblemError } from '../http/problem.ts';
import { PhoneSessions } from '../phone/sessions.ts';
import { idIn, OneRide } from '../rides/customer.controller.ts';
import { onceForPhone } from '../rides/once.ts';
import { Bearer, ForPhones, personAtRide } from '../rides/person.ts';
import { change, DRIVEN, hasEnded, later, lockRide, placeOf, refused } from '../rides/ride.ts';
import { lineIn, minutesOf, RidePlace, shareUrlOf, VehicleType } from '../rides/shapes.ts';
import { numbersNow } from '../settings/settings.ts';
import { hashOf, Secrets } from '../staff/secrets.ts';

const Moment = z.iso.datetime();
const SharedLink = z.object({ url: z.string() }).meta({ id: 'SharedLink' });
type SharedLink = z.infer<typeof SharedLink>;

const SharedCaptain = z
  .object({
    firstName: z.string(),
    vehicleType: VehicleType,
    model: z.string(),
    colour: z.string(),
    plate: z.string(),
    position: CityPlace.nullable(),
    positionAt: Moment.nullable(),
    minutes: z.int().nullable().describe('Until the pickup point, and then until the destination.'),
    wayId: z.string().nullable(),
    line: z.array(CityPlace).nullable().describe('Null when the page has the way with this `wayId` already.'),
  })
  .meta({ id: 'SharedCaptain' });
const SharedRide = z
  .object({
    now: Moment,
    state: z
      .enum(['coming', 'at_pickup', 'riding', 'searching', 'arrived', 'broke', 'cancelled'])
      .describe('`broke` ended on the way, `cancelled` before the customer was in the car.'),
    firstName: z.string(),
    gender: z.enum(['man', 'woman']).describe('For the words of the page.'),
    captain: SharedCaptain.nullable(),
    from: RidePlace.nullable().describe('While the ride is on.'),
    to: RidePlace.nullable(),
    toName: z.string().nullable(),
    endedAt: Moment.nullable(),
    linkEndsAt: Moment.nullable().describe('From then on the link opens nothing.'),
  })
  .meta({ id: 'SharedRide', description: 'Never a number, a start code, a price or a family name.' });
type SharedRide = z.infer<typeof SharedRide>;

/** For a link that is over, was stopped or never existed: nobody learns which of them it is (AC-2). */
const over = () => new ProblemError(404, 'share_over', 'This link opens nothing');

@Injectable()
export class Sharing {
  readonly #database: Database;
  readonly #secrets: Secrets;

  constructor(@Inject(Database) database: Database, @Inject(Secrets) secrets: Secrets) {
    this.#database = database;
    this.#secrets = secrets;
  }

  /** The same address as long as nobody stops it, also when the ride gets another captain. */
  async share(customerId: string, key: string, rideId: string): Promise<string> {
    await onceForPhone(
      this.#database,
      { key, personId: customerId, asked: ['share', rideId] },
      async (trx) => {
        const ride = await lockRide(trx, rideId, { customer: customerId });
        if (await this.#living(rideId, trx)) return { rideId };
        if (!(DRIVEN as string[]).includes(ride.state)) throw refused(`This ride is ${ride.state}`);
        const token = randomBytes(16).toString('base64url');
        await trx
          .insertInto('share_links')
          .values({
            ...{ ride_id: rideId, token_hash: hashOf(token) },
            token: this.#secrets.encrypt(Buffer.from(token), rideId, 'share'),
          })
          .execute();
        await change(trx, rideId, {});
        return { rideId };
      },
    );
    const living = await this.#living(rideId);
    // The same request again, after somebody has stopped it.
    if (!living) throw over();
    return shareUrlOf(this.#secrets, rideId, living.token);
  }

  async stop(customerId: string, key: string, rideId: string): Promise<void> {
    await onceForPhone(
      this.#database,
      { key, personId: customerId, asked: ['stop sharing', rideId] },
      async (trx) => {
        const ride = await lockRide(trx, rideId, { customer: customerId });
        const stopped = await trx
          .updateTable('share_links')
          .set({ stopped_at: sql`clock_timestamp()` })
          .where('ride_id', '=', rideId)
          .where('stopped_at', 'is', null)
          .returning('id')
          .execute();
        // A ride that has ended is never changed, and its phone shows no sharing.
        if (stopped.length > 0 && !hasEnded(ride.state)) await change(trx, rideId, {});
        return { rideId };
      },
    );
  }

  #living(rideId: string, db: Pick<Database, 'selectFrom'> = this.#database) {
    return db
      .selectFrom('share_links')
      .select('token')
      .where('ride_id', '=', rideId)
      .where('stopped_at', 'is', null)
      .executeTakeFirst();
  }

  async see(token: string, has?: string): Promise<SharedRide> {
    const row = await this.#database
      .selectFrom('share_links as l')
      .innerJoin('rides as r', 'r.id', 'l.ride_id')
      .innerJoin('customers as c', 'c.id', 'r.customer_id')
      .leftJoin('captains as k', 'k.id', 'r.captain_id')
      .leftJoin('captain_work as w', 'w.captain_id', 'r.captain_id')
      .select(['r.state', 'r.state_since', 'r.stop_reason', 'r.arrival_seconds', 'r.from_name', 'r.to_name'])
      .select(['r.car_type', 'r.car_model', 'r.car_colour', 'r.car_plate', 'k.first_name as captain'])
      .select(['c.first_name', 'c.gender', 'w.place_at'])
      .select([
        placeOf('r.from_place').$notNull().as('from'),
        placeOf('r.to_place').$notNull().as('to'),
        placeOf('w.place').as('position'),
        sql<Date>`clock_timestamp()`.as('now'),
        sql<{ coordinates: [number, number][] } | null>`case r.state
          when 'accepted' then st_asgeojson(r.arrival_line)::json
          when 'in_progress' then (select st_asgeojson(q.line)::json from ride_prices p
            join ride_quotes q on q.id = p.quote_id where p.ride_id = r.id order by p.id desc limit 1) end`.as(
          'line',
        ),
        sql<
          string | null
        >`(select from_state from ride_events e where e.ride_id = r.id and e.to_state = r.state
          order by e.id desc limit 1)`.as('came_from'),
      ])
      .where('l.token_hash', '=', hashOf(token))
      .where('l.stopped_at', 'is', null)
      .executeTakeFirst();
    if (!row) throw over();
    const isOver = hasEnded(row.state);
    const { shareAfterArrivalMinutes } = await numbersNow(this.#database, 'shareAfterArrivalMinutes');
    const linkEndsAt = later(row.state_since, shareAfterArrivalMinutes * 60);
    if (isOver && row.now >= linkEndsAt) throw over();
    const state = stateOf(row);
    const line = row.line && lineIn(row.line);
    const wayId = line && createHash('sha256').update(JSON.stringify(line)).digest('hex').slice(0, 12);
    return {
      now: row.now.toISOString(),
      state,
      firstName: row.first_name,
      gender: row.gender as SharedRide['gender'],
      captain:
        isOver || row.car_plate === null
          ? null
          : {
              firstName: row.captain ?? '',
              vehicleType: row.car_type as z.infer<typeof VehicleType>,
              model: row.car_model ?? '',
              colour: row.car_colour ?? '',
              plate: row.car_plate,
              position: row.position,
              positionAt: row.place_at?.toISOString() ?? null,
              minutes: row.arrival_seconds === null ? null : minutesOf(row.arrival_seconds),
              wayId,
              line: wayId === (has ?? null) ? null : line,
            },
      from: isOver ? null : { ...row.from, name: row.from_name },
      to: isOver ? null : { ...row.to, name: row.to_name },
      // Before the start nobody went anywhere.
      toName: state === 'cancelled' ? null : row.to_name,
      endedAt: isOver ? row.state_since.toISOString() : null,
      linkEndsAt: isOver ? linkEndsAt.toISOString() : null,
    };
  }
}

function stateOf(row: {
  state: string;
  stop_reason: string | null;
  came_from: string | null;
}): SharedRide['state'] {
  switch (row.state) {
    case 'accepted':
      return 'coming';
    case 'arrived':
      return 'at_pickup';
    case 'in_progress':
      return 'riding';
    case 'searching':
      return 'searching';
    case 'completed':
      return row.stop_reason ? 'broke' : 'arrived';
    default:
      return row.came_from === 'in_progress' ? 'broke' : 'cancelled';
  }
}

@Controller('v1')
export class SharingController {
  readonly #sessions: PhoneSessions;
  readonly #sharing: Sharing;

  constructor(@Inject(PhoneSessions) sessions: PhoneSessions, @Inject(Sharing) sharing: Sharing) {
    this.#sessions = sessions;
    this.#sharing = sharing;
  }

  @Post('rides/:id/share')
  @HttpCode(200)
  @ForPhones()
  @OneRide()
  @ApiOperation({ operationId: 'shareRide', description: 'The same address until somebody stops it.' })
  @ApiResponse({ status: 200, description: 'What the family opens', standardSchema: SharedLink })
  async share(
    @IdempotencyKey() key: string,
    @Bearer() token: string | undefined,
    @Param('id') id: string,
  ): Promise<SharedLink> {
    const customerId = await personAtRide(this.#sessions, token, 'customer');
    return { url: await this.#sharing.share(customerId, key, idIn(id)) };
  }

  @Post('rides/:id/share/stop')
  @HttpCode(204)
  @ForPhones()
  @OneRide()
  @ApiOperation({ operationId: 'stopSharingRide' })
  @ApiResponse({ status: 204, description: 'The address opens nothing any more' })
  async stop(
    @IdempotencyKey() key: string,
    @Bearer() token: string | undefined,
    @Param('id') id: string,
  ): Promise<void> {
    const customerId = await personAtRide(this.#sessions, token, 'customer');
    await this.#sharing.stop(customerId, key, idIn(id));
  }

  @Get('shared-rides/:token')
  @Header('X-Robots-Tag', 'noindex, nofollow')
  @Header('Referrer-Policy', 'no-referrer')
  @ApiOperation({ operationId: 'getSharedRide', description: 'Without a sign-in. Ask every 5 seconds.' })
  @ApiQuery({ name: 'has', required: false, description: 'The `wayId` that the page has drawn.' })
  @ApiResponse({ status: 200, description: 'What the family sees now', standardSchema: SharedRide })
  @ApiResponse({ status: 'default', description: 'Over, or it never existed', standardSchema: Problem })
  see(@Param('token') token: string, @Query('has') has?: string): Promise<SharedRide> {
    return this.#sharing.see(token, typeof has === 'string' ? has : undefined);
  }
}
