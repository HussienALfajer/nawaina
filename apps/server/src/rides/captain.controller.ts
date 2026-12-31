import { Body, Controller, Get, HttpCode, Inject, Param, Post } from '@nestjs/common';
import { ApiOperation, ApiResponse } from '@nestjs/swagger';
import { z } from 'zod';
import { CityPlace } from '../city/place.ts';
import { Database } from '../database/database.ts';
import { IdempotencyKey } from '../http/idempotency-key.ts';
import { report } from '../money/corrections.ts';
import { PhoneSessions } from '../phone/sessions.ts';

import { type Action, CaptainRides, type Sent, WHY_LEFT } from './captain-rides.ts';
import { idIn, OneRide } from './customer.controller.ts';
import { onceForPhone } from './once.ts';
import { Bearer, ForPhones, personAtRide, personIn } from './person.ts';
import {
  CaptainRide,
  CaptainWay,
  listRides,
  RideList,
  RideSummary,
  rideForCaptain,
  summaryForCaptain,
  Work,
  workOf,
} from './shapes.ts';

const SetWork = z.object({ atWork: z.boolean() }).meta({ id: 'SetWork' });
type SetWork = z.infer<typeof SetWork>;
const Clock = z.iso.datetime();
const Accuracy = z.number().min(0).max(100_000).describe('In metres.');
const SENT = Clock.describe('When the phone sends this, by its own clock, which may be wrong.');
const NewPosition = z
  .object({
    place: CityPlace,
    accuracy: Accuracy.nullable(),
    takenAt: Clock.describe('By the clock of the phone.'),
    sentAt: SENT,
    isFaked: z
      .boolean()
      .optional()
      .describe('The system of the phone says that a program made this place up.'),
  })
  .meta({ id: 'NewPosition' });
type NewPosition = z.infer<typeof NewPosition>;

const FromHere = z
  .object({
    rideId: z.uuid().describe('The ride that is on. A late question about another one gets no way.'),
    place: CityPlace,
    heading: z.int().min(0).max(359).nullable().describe('In degrees from north. Null while the car stands.'),
  })
  .meta({ id: 'FromHere' });
type FromHere = z.infer<typeof FromHere>;

const Step = z
  .object({
    place: CityPlace.nullable().describe('Null when the phone does not know.'),
    accuracy: Accuracy.nullable(),
    happenedAt: Clock.describe('When the captain did it, by the clock of the phone.'),
    sentAt: SENT,
  })
  .meta({ id: 'CaptainStep' });
type Step = z.infer<typeof Step>;
const Start = Step.extend({ code: z.string().regex(/^\d{4}$/) }).meta({ id: 'StartStep' });
type Start = z.infer<typeof Start>;
/** 100 million SYP: only against a typing error. */
const Amount = z.int().min(0).max(10_000_000_000).describe('In minor units.');
const Stop = Step.extend({
  reason: z.enum(['customer_wants_out', 'car_broken']),
  shownPrice: Amount.nullish().describe(
    'Without internet: what the phone took from `priceAlong` and showed.',
  ),
}).meta({ id: 'StopStep' });
type Stop = z.infer<typeof Stop>;
const Finish = Step.extend({ received: Amount.describe('The cash, in minor units.') }).meta({
  id: 'FinishStep',
});
type Finish = z.infer<typeof Finish>;

const PaidLess = z
  .object({ amount: Amount.describe('What the customer paid, less than the price. In minor units.') })
  .meta({ id: 'PaidLess' });
type PaidLess = z.infer<typeof PaidLess>;

const Shown = (description = 'The ride as it is now. One that had ended meanwhile stays as it ended.') =>
  ApiResponse({ status: 200, description, standardSchema: CaptainRide });
const ShownWork = () =>
  ApiResponse({ status: 200, description: 'Everything this app shows', standardSchema: Work });

const Withdrawal = z
  .object({ reason: z.enum(WHY_LEFT).optional().describe('For the team. It counts nowhere.') })
  .optional()
  .meta({ id: 'Withdrawal', description: 'Older apps send none.' });
type Withdrawal = z.infer<typeof Withdrawal>;

/** What the captain app asks (F038 to F040). No answer holds the start code or a phone number. */
@Controller('v1/captain')
export class CaptainRideController {
  readonly #database: Database;
  readonly #sessions: PhoneSessions;
  readonly #rides: CaptainRides;

  constructor(
    @Inject(Database) database: Database,
    @Inject(PhoneSessions) sessions: PhoneSessions,
    @Inject(CaptainRides) rides: CaptainRides,
  ) {
    this.#database = database;
    this.#sessions = sessions;
    this.#rides = rides;
  }

  @Get('work')
  @ForPhones()
  @ApiOperation({
    operationId: 'getWork',
    description: 'What `GET /v1/live` sends to a captain, for a phone that cannot hold a connection.',
  })
  @ShownWork()
  async work(@Bearer() token: string | undefined): Promise<Work> {
    const captainId = await personIn(this.#sessions, token, 'captain');
    await this.#rides.heard(captainId);
    return workOf(this.#database, captainId);
  }

  @Post('work')
  @HttpCode(200)
  @ForPhones()
  @ApiOperation({ operationId: 'setWork', description: 'Also the answer to «هل ما زلت هنا؟».' })
  @ShownWork()
  async setWork(
    @IdempotencyKey() key: string,
    @Bearer() token: string | undefined,
    @Body({ schema: SetWork }) { atWork }: SetWork,
  ): Promise<Work> {
    const captainId = await personIn(this.#sessions, token, 'captain');
    await this.#rides.setAtWork({ captainId, key }, atWork);
    return workOf(this.#database, captainId);
  }

  /** The key only for the rule: the same position twice changes nothing, so none is saved. */
  @Post('position')
  @HttpCode(204)
  @ForPhones()
  @ApiOperation({ operationId: 'sendPosition' })
  @ApiResponse({ status: 204, description: 'Heard. Outside the work it is thrown away.' })
  async position(
    @IdempotencyKey() _key: string,
    @Bearer() token: string | undefined,
    @Body({ schema: NewPosition }) { takenAt: happenedAt, ...sent }: NewPosition,
  ): Promise<void> {
    const captainId = await personIn(this.#sessions, token, 'captain');
    await this.#rides.position(captainId, { ...sent, happenedAt });
  }

  @Post('offers/:id/accept')
  @HttpCode(200)
  @ForPhones()
  @OneRide()
  @ApiOperation({ operationId: 'acceptOffer' })
  @Shown('The ride belongs to this captain')
  async accept(
    @IdempotencyKey() key: string,
    @Bearer() token: string | undefined,
    @Param('id') id: string,
  ): Promise<CaptainRide> {
    const captainId = await personAtRide(this.#sessions, token, 'captain');
    const rideId = await this.#rides.accept({ captainId, key }, idIn(id));
    return rideForCaptain(this.#database, rideId, captainId);
  }

  @Post('offers/:id/refuse')
  @HttpCode(200)
  @ForPhones()
  @OneRide()
  @ApiOperation({ operationId: 'refuseOffer' })
  @ShownWork()
  async refuse(
    @IdempotencyKey() key: string,
    @Bearer() token: string | undefined,
    @Param('id') id: string,
  ): Promise<Work> {
    const captainId = await personAtRide(this.#sessions, token, 'captain');
    await this.#rides.refuse({ captainId, key }, idIn(id));
    return workOf(this.#database, captainId);
  }

  @Get('rides')
  @ForPhones()
  @ApiOperation({ operationId: 'getCaptainRides' })
  @ApiResponse({ status: 200, description: 'The last 50, the newest first', standardSchema: RideList })
  async list(@Bearer() token: string | undefined): Promise<RideList> {
    const captainId = await personIn(this.#sessions, token, 'captain');
    return listRides(this.#database, 'r.captain_id', captainId);
  }

  /** Also by one who is suspended: it is about a ride that is over. */
  @Post('rides/:id/non-payment')
  @HttpCode(200)
  @ForPhones()
  @OneRide()
  @ApiOperation({ operationId: 'reportNonPayment', description: 'The customer paid less than the price.' })
  @ApiResponse({ status: 200, description: 'The team asks the customer', standardSchema: RideSummary })
  async reportNonPayment(
    @IdempotencyKey() key: string,
    @Bearer() token: string | undefined,
    @Param('id') id: string,
    @Body({ schema: PaidLess }) { amount }: PaidLess,
  ): Promise<RideSummary> {
    const captainId = await personIn(this.#sessions, token, 'captain');
    const rideId = idIn(id);
    const request = { key, personId: captainId, asked: ['non-payment', rideId, amount] };
    await onceForPhone(this.#database, request, async (trx) => {
      await report(trx, { rideId, captainId, amount });
      return { rideId };
    });
    return summaryForCaptain(this.#database, rideId, captainId);
  }

  @Get('rides/:id')
  @ForPhones()
  @OneRide()
  @ApiOperation({ operationId: 'getCaptainRide' })
  @Shown()
  async one(@Bearer() token: string | undefined, @Param('id') id: string): Promise<CaptainRide> {
    const captainId = await personAtRide(this.#sessions, token, 'captain');
    return rideForCaptain(this.#database, idIn(id), captainId);
  }

  @Post('rides/:id/withdraw')
  @HttpCode(200)
  @ForPhones()
  @OneRide()
  @ApiOperation({ operationId: 'withdrawFromRide' })
  @ShownWork()
  async withdraw(
    @IdempotencyKey() key: string,
    @Bearer() token: string | undefined,
    @Param('id') id: string,
    @Body({ schema: Withdrawal }) why: Withdrawal,
  ): Promise<Work> {
    const captainId = await personAtRide(this.#sessions, token, 'captain');
    await this.#rides.withdraw({ captainId, key }, idIn(id), why?.reason);
    return workOf(this.#database, captainId);
  }

  /** A question, although it is a POST: a place never stands in an address. The key only for the rule. */
  @Post('way')
  @HttpCode(200)
  @ForPhones()
  @ApiOperation({
    operationId: 'getWayFromHere',
    description:
      'For a car that drives another street: to the customer until the arrival, then to the destination. The price stays.',
  })
  @ApiResponse({ status: 200, description: 'The best way from here', standardSchema: CaptainWay })
  async way(
    @IdempotencyKey() _key: string,
    @Bearer() token: string | undefined,
    @Body({ schema: FromHere }) { rideId, place, heading }: FromHere,
  ): Promise<CaptainWay> {
    const captainId = await personAtRide(this.#sessions, token, 'captain');
    const { metres, seconds, line, turns } = await this.#rides.wayFrom(
      captainId,
      idIn(rideId),
      place,
      heading,
    );
    return { metres, seconds, line, turns };
  }

  @Post('rides/:id/arrive')
  @HttpCode(200)
  @ForPhones()
  @OneRide()
  @ApiOperation({ operationId: 'arrive' })
  @Shown()
  arrive(
    @IdempotencyKey() key: string,
    @Bearer() token: string | undefined,
    @Param('id') id: string,
    @Body({ schema: Step }) sent: Step,
  ): Promise<CaptainRide> {
    return this.#act({ key, token, id }, { do: 'arrive' }, sent);
  }

  @Post('rides/:id/start')
  @HttpCode(200)
  @ForPhones()
  @OneRide()
  @ApiOperation({ operationId: 'startRide' })
  @Shown()
  start(
    @IdempotencyKey() key: string,
    @Bearer() token: string | undefined,
    @Param('id') id: string,
    @Body({ schema: Start }) { code, ...sent }: Start,
  ): Promise<CaptainRide> {
    return this.#act({ key, token, id }, { do: 'start', code }, sent);
  }

  @Post('rides/:id/no-show')
  @HttpCode(200)
  @ForPhones()
  @OneRide()
  @ApiOperation({ operationId: 'reportNoShow' })
  @Shown()
  noShow(
    @IdempotencyKey() key: string,
    @Bearer() token: string | undefined,
    @Param('id') id: string,
    @Body({ schema: Step }) sent: Step,
  ): Promise<CaptainRide> {
    return this.#act({ key, token, id }, { do: 'no-show' }, sent);
  }

  @Post('rides/:id/stop')
  @HttpCode(200)
  @ForPhones()
  @OneRide()
  @ApiOperation({
    operationId: 'stopRide',
    description: 'With `customer_wants_out` the ride waits for `finish` with the amount.',
  })
  @Shown()
  stop(
    @IdempotencyKey() key: string,
    @Bearer() token: string | undefined,
    @Param('id') id: string,
    @Body({ schema: Stop }) { reason, shownPrice, ...sent }: Stop,
  ): Promise<CaptainRide> {
    return this.#act({ key, token, id }, { do: 'stop', reason, shownPrice }, sent);
  }

  @Post('rides/:id/finish')
  @HttpCode(200)
  @ForPhones()
  @OneRide()
  @ApiOperation({ operationId: 'finishRide' })
  @Shown()
  finish(
    @IdempotencyKey() key: string,
    @Bearer() token: string | undefined,
    @Param('id') id: string,
    @Body({ schema: Finish }) { received, ...sent }: Finish,
  ): Promise<CaptainRide> {
    return this.#act({ key, token, id }, { do: 'finish', received }, sent);
  }

  async #act(
    { key, token, id }: { key: string; token: string | undefined; id: string },
    action: Action,
    sent: Sent,
  ): Promise<CaptainRide> {
    const captainId = await personAtRide(this.#sessions, token, 'captain');
    await this.#rides.act({ captainId, key }, idIn(id), action, sent);
    return rideForCaptain(this.#database, id, captainId);
  }
}
