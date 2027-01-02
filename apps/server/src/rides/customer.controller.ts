import { Body, Controller, Get, HttpCode, Inject, Param, Post, Query, Req, Res } from '@nestjs/common';
import { ApiExcludeEndpoint, ApiOperation, ApiParam, ApiQuery, ApiResponse } from '@nestjs/swagger';
import type { Request, Response } from 'express';
import { z } from 'zod';
import { typeOf } from '../captains/picture.ts';
import { CityPlace } from '../city/place.ts';
import { Database } from '../database/database.ts';
import { requiredSetting } from '../environment.ts';
import { IdempotencyKey } from '../http/idempotency-key.ts';
import { PhoneSessions } from '../phone/sessions.ts';
import { type Point, streetAt } from '../routes/routes.ts';
import { Secrets } from '../staff/secrets.ts';
import { CustomerRides } from './customer-rides.ts';
import { Live } from './live.ts';
import { Bearer, ForPhones, personAtRide, personIn } from './person.ts';
import { readQuote } from './quotes.ts';
import { notFound } from './ride.ts';
import {
  CurrentRide,
  currentRide,
  listRides,
  NamedPlace,
  Quote,
  quoteFor,
  Ride,
  RideList,
  rideForCustomer,
  VehicleType,
  Words,
} from './shapes.ts';

const ChosenPlace = NamedPlace.extend({
  landmarkId: z
    .uuid()
    .nullish()
    .describe('When it is a place of the list. Then our own record says where it is and what it is called.'),
  doorId: z.uuid().nullish().describe('One of its doors. Without one it is the main entrance (RIDE-44).'),
}).meta({ id: 'ChosenPlace' });
const NewQuote = z
  .object({ from: ChosenPlace, to: ChosenPlace, vehicleType: VehicleType })
  .meta({ id: 'NewQuote' });
type NewQuote = z.infer<typeof NewQuote>;
const NewRide = z
  .object({ quoteId: z.uuid(), note: Words(200).nullish().describe('For the captain.') })
  .meta({ id: 'NewRide' });
type NewRide = z.infer<typeof NewRide>;
const NewDestination = z.object({ to: ChosenPlace }).meta({ id: 'NewDestination' });
type NewDestination = z.infer<typeof NewDestination>;
const Cancellation = z
  .object({
    shownPenalty: z
      .int()
      .min(0)
      .max(100_000_00)
      .optional()
      .describe('What the page said it costs, in minor units. Left out, it said that it is free.'),
  })
  .optional()
  .meta({ id: 'RideCancellation', description: 'Older apps send none.' });
type Cancellation = z.infer<typeof Cancellation>;
const RideAnswer = z
  .object({
    question: z.enum(['new_destination', 'in_his_car', 'stop_reason']),
    answer: z.enum(['yes', 'no']).describe('To `stop_reason`, no means «هذا غير صحيح».'),
    quoteId: z.uuid().optional().describe('With `new_destination`: the price that the customer saw.'),
  })
  .refine(({ question, quoteId }) => question !== 'new_destination' || quoteId, 'Which price?')
  .meta({ id: 'RideAnswer' });
type RideAnswer = z.infer<typeof RideAnswer>;
const GivenUpOrder = z
  .object({ orderKey: z.uuid().describe('The Idempotency-Key of the order.') })
  .meta({ id: 'GivenUpOrder' });
type GivenUpOrder = z.infer<typeof GivenUpOrder>;
const GivenUp = z
  .object({
    ride: Ride.nullable().describe('Null when the order had not arrived. It is refused if it does.'),
  })
  .meta({ id: 'GivenUp' });
type GivenUp = z.infer<typeof GivenUp>;
const CaptainNear = z.object({ isNear: z.boolean() }).meta({ id: 'CaptainNear' });
type CaptainNear = z.infer<typeof CaptainNear>;
const Street = z.object({ name: z.string().nullable() }).meta({ id: 'Street' });
type Street = z.infer<typeof Street>;

export const Id = z.uuid();
/** An ID that is none belongs to nobody, like one that does not exist. */
export const idIn = (id: string): string => {
  if (!Id.safeParse(id).success) throw notFound();
  return id;
};
export const OneRide = () => ApiParam({ name: 'id', schema: { type: 'string', format: 'uuid' } });

/** What the customer app asks about rides (F002 to F008). */
@Controller('v1')
export class CustomerRideController {
  readonly #database: Database;
  readonly #sessions: PhoneSessions;
  readonly #secrets: Secrets;
  readonly #rides: CustomerRides;
  readonly #live: Live;

  constructor(
    @Inject(Database) database: Database,
    @Inject(PhoneSessions) sessions: PhoneSessions,
    @Inject(Secrets) secrets: Secrets,
    @Inject(CustomerRides) rides: CustomerRides,
    @Inject(Live) live: Live,
  ) {
    this.#database = database;
    this.#sessions = sessions;
    this.#secrets = secrets;
    this.#rides = rides;
    this.#live = live;
  }

  @Post('quotes')
  @ForPhones()
  @ApiOperation({ operationId: 'createQuote' })
  @ApiResponse({ status: 201, description: 'A price that holds for a few minutes', standardSchema: Quote })
  async quote(
    @IdempotencyKey() key: string,
    @Bearer() token: string | undefined,
    @Body({ schema: NewQuote }) asked: NewQuote,
  ): Promise<Quote> {
    const customerId = await personIn(this.#sessions, token, 'customer');
    const id = await this.#rides.quote({ customerId, key }, asked);
    return quoteFor(this.#database, await readQuote(this.#database, id, customerId), customerId);
  }

  /** In the body and not in the address, because a place says where somebody is. */
  @Post('street')
  @HttpCode(200)
  @ForPhones()
  @ApiOperation({ operationId: 'findStreet', description: 'Reads only, so it needs no key.' })
  @ApiResponse({ status: 200, description: 'The name of the street at a point', standardSchema: Street })
  async street(
    @Bearer() token: string | undefined,
    @Body({ schema: CityPlace }) place: Point,
  ): Promise<Street> {
    await personIn(this.#sessions, token, 'customer');
    return { name: await streetAt(requiredSetting('ROUTING_URL'), place) };
  }

  @Get('quotes/:id')
  @ForPhones()
  @OneRide()
  @ApiOperation({ operationId: 'getQuote' })
  @ApiResponse({ status: 200, description: 'The same price, whatever changed since', standardSchema: Quote })
  async oneQuote(@Bearer() token: string | undefined, @Param('id') id: string): Promise<Quote> {
    const customerId = await personAtRide(this.#sessions, token, 'customer');
    return quoteFor(this.#database, await readQuote(this.#database, idIn(id), customerId), customerId);
  }

  /** A question, although it is a POST: each one is counted. The key only for the rule. */
  @Post('quotes/:id/captain-near')
  @HttpCode(200)
  @ForPhones()
  @OneRide()
  @ApiOperation({
    operationId: 'isCaptainNear',
    description: 'Before an order from Aleppo, where few of our cars stand. Nothing is ordered by it.',
  })
  @ApiResponse({ status: 200, description: 'Yes or no, and nothing about them', standardSchema: CaptainNear })
  async isNear(
    @IdempotencyKey() _key: string,
    @Bearer() token: string | undefined,
    @Param('id') id: string,
  ): Promise<CaptainNear> {
    const customerId = await personIn(this.#sessions, token, 'customer');
    return { isNear: await this.#rides.isCaptainNear(customerId, idIn(id)) };
  }

  @Post('rides')
  @ForPhones()
  @ApiOperation({ operationId: 'createRide' })
  @ApiResponse({ status: 201, description: 'Looking for a captain', standardSchema: Ride })
  async order(
    @IdempotencyKey() key: string,
    @Bearer() token: string | undefined,
    @Body({ schema: NewRide }) asked: NewRide,
  ): Promise<Ride> {
    const customerId = await personIn(this.#sessions, token, 'customer');
    return this.#show(await this.#rides.order({ customerId, key }, asked), customerId);
  }

  @Get('rides')
  @ForPhones()
  @ApiOperation({ operationId: 'getRides' })
  @ApiQuery({
    ...{ name: 'before', required: false, schema: { type: 'string', format: 'uuid' } },
    description: 'The ID of the oldest ride that the phone has, for the 50 before it.',
  })
  @ApiResponse({ status: 200, description: 'The last 50, the newest first', standardSchema: RideList })
  async list(
    @Bearer() token: string | undefined,
    @Query('before') before: string | undefined,
  ): Promise<RideList> {
    const customerId = await personIn(this.#sessions, token, 'customer');
    return listRides(this.#database, 'r.customer_id', customerId, before && idIn(before));
  }

  @Get('rides/current')
  @ForPhones()
  @ApiOperation({
    operationId: 'getCurrentRide',
    description: 'What `GET /v1/live` sends to a customer, for a phone that cannot hold a connection.',
  })
  @ApiResponse({ status: 200, description: 'The present ride, or none', standardSchema: CurrentRide })
  async current(@Bearer() token: string | undefined): Promise<CurrentRide> {
    const customerId = await personIn(this.#sessions, token, 'customer');
    return currentRide(this.#database, this.#secrets, customerId);
  }

  @Post('rides/give-up')
  @HttpCode(200)
  @ForPhones()
  @ApiOperation({
    operationId: 'giveUpOrder',
    description:
      'For an order without an answer. It may be kept until there is a connection. A ride that would cost something by now stays.',
  })
  @ApiResponse({ status: 200, description: 'The ride as it is now, or none', standardSchema: GivenUp })
  async giveUp(
    @IdempotencyKey() key: string,
    @Bearer() token: string | undefined,
    @Body({ schema: GivenUpOrder }) { orderKey }: GivenUpOrder,
  ): Promise<GivenUp> {
    const customerId = await personIn(this.#sessions, token, 'customer');
    const id = await this.#rides.giveUp({ customerId, key }, orderKey);
    return { ride: id ? await this.#show(id, customerId) : null };
  }

  @Get('rides/:id')
  @ForPhones()
  @OneRide()
  @ApiOperation({ operationId: 'getRide' })
  @ApiResponse({ status: 200, description: 'One ride of this customer', standardSchema: Ride })
  async one(@Bearer() token: string | undefined, @Param('id') id: string): Promise<Ride> {
    return this.#show(idIn(id), await personAtRide(this.#sessions, token, 'customer'));
  }

  @Get('rides/:id/captain-photo')
  @ForPhones()
  @OneRide()
  @ApiOperation({ operationId: 'getCaptainPhoto' })
  @ApiResponse({
    ...{ status: 200, description: 'The captain of this ride' },
    content: {
      'image/webp': { schema: { type: 'string', format: 'binary' } },
      'image/jpeg': { schema: { type: 'string', format: 'binary' } },
    },
  })
  async photo(
    @Bearer() token: string | undefined,
    @Param('id') id: string,
    @Res() response: Response,
  ): Promise<void> {
    const customerId = await personAtRide(this.#sessions, token, 'customer');
    const photo = await this.#database
      .selectFrom('rides as r')
      .innerJoin('photos as p', 'p.captain_id', 'r.captain_id')
      .select('p.picture')
      .where('r.id', '=', idIn(id))
      .where('r.customer_id', '=', customerId)
      .executeTakeFirst();
    if (!photo) throw notFound();
    response.type(typeOf(photo.picture) ?? 'image/webp').setHeader('Cache-Control', 'private, max-age=3600');
    response.send(photo.picture);
  }

  @Post('rides/:id/cancel')
  @HttpCode(200)
  @ForPhones()
  @OneRide()
  @ApiOperation({
    operationId: 'cancelRide',
    description:
      'With `cancel_costs_more` nothing was cancelled: it costs more than the page said, and `costs` says how much.',
  })
  @ApiResponse({ status: 200, description: 'Cancelled', standardSchema: Ride })
  async cancel(
    @IdempotencyKey() key: string,
    @Bearer() token: string | undefined,
    @Param('id') id: string,
    @Body({ schema: Cancellation }) asked: Cancellation,
  ): Promise<Ride> {
    const customerId = await personAtRide(this.#sessions, token, 'customer');
    await this.#rides.cancel({ customerId, key }, idIn(id), asked?.shownPenalty);
    return this.#show(id, customerId);
  }

  @Post('rides/:id/destination')
  @ForPhones()
  @OneRide()
  @ApiOperation({
    operationId: 'proposeDestination',
    description: 'Only the price of it. The ride changes when the customer says yes with `answers`.',
  })
  @ApiResponse({ status: 201, description: 'What the ride would cost', standardSchema: Quote })
  async destination(
    @IdempotencyKey() key: string,
    @Bearer() token: string | undefined,
    @Param('id') id: string,
    @Body({ schema: NewDestination }) { to }: NewDestination,
  ): Promise<Quote> {
    const customerId = await personAtRide(this.#sessions, token, 'customer');
    const quoteId = await this.#rides.destination({ customerId, key }, idIn(id), to);
    return quoteFor(this.#database, await readQuote(this.#database, quoteId, customerId), customerId);
  }

  @Post('rides/:id/answers')
  @HttpCode(200)
  @ForPhones()
  @OneRide()
  @ApiOperation({ operationId: 'answerRide' })
  @ApiResponse({ status: 200, description: 'The ride after the answer', standardSchema: Ride })
  async answer(
    @IdempotencyKey() key: string,
    @Bearer() token: string | undefined,
    @Param('id') id: string,
    @Body({ schema: RideAnswer }) answered: RideAnswer,
  ): Promise<Ride> {
    const customerId = await personAtRide(this.#sessions, token, 'customer');
    await this.#rides.answer({ customerId, key }, idIn(id), answered);
    return this.#show(id, customerId);
  }

  /** For both apps. Not in the contract, whose clients know no answer without an end. */
  @Get('live')
  @ApiExcludeEndpoint()
  live(@Req() request: Request, @Res() response: Response): Promise<void> {
    return this.#live.open(request, response);
  }

  #show(id: string, customerId: string): Promise<Ride> {
    return rideForCustomer(this.#database, this.#secrets, id, customerId);
  }
}
