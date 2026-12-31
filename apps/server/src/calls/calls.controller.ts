// What both apps ask about calls. How a call stands comes with the ride, over the open connection or when it is asked for.
import { Body, Controller, HttpCode, Inject, Param, Post } from '@nestjs/common';
import { ApiOperation, ApiResponse } from '@nestjs/swagger';
import { z } from 'zod';
import { Database } from '../database/database.ts';
import { IdempotencyKey } from '../http/idempotency-key.ts';
import { PhoneSessions } from '../phone/sessions.ts';
import { idIn, OneRide } from '../rides/customer.controller.ts';
import { Bearer, ForPhones } from '../rides/person.ts';
import { noChat } from '../writing/chats.ts';
import type { PhonePerson } from '../writing/who.ts';
import { whoAsksAboutARide } from '../writing/who.ts';
import { Calls, over } from './calls.ts';
import { callFor, callOf, RideCall, Round, SignalKind } from './shape.ts';

const NewCall = z
  .object({ conversationId: z.uuid().describe('So that it rings at the captain it was meant for.') })
  .meta({ id: 'NewCall' });
type NewCall = z.infer<typeof NewCall>;
const EndedCall = z
  .object({
    how: z
      .enum(['done', 'lost', 'phone_call'])
      .describe('`lost`: the network did not come back. `phone_call`: an ordinary call came.'),
  })
  .meta({ id: 'EndedCall' });
type EndedCall = z.infer<typeof EndedCall>;
const NewSignal = z
  .object({
    round: Round.describe('Each new start of the connection is another one. The caller counts them.'),
    kind: SignalKind,
    text: z.string().max(10_000),
  })
  .meta({ id: 'NewCallSignal' });
type NewSignal = z.infer<typeof NewSignal>;

@Controller('v1')
export class CallsController {
  readonly #database: Database;
  readonly #sessions: PhoneSessions;
  readonly #calls: Calls;

  constructor(
    @Inject(Database) database: Database,
    @Inject(PhoneSessions) sessions: PhoneSessions,
    @Inject(Calls) calls: Calls,
  ) {
    this.#database = database;
    this.#sessions = sessions;
    this.#calls = calls;
  }

  @Post('rides/:id/calls')
  @ForPhones()
  @OneRide()
  @ApiOperation({
    operationId: 'callInRide',
    description: 'It rings on the other phone when the app is open there.',
  })
  @ApiResponse({ status: 201, description: 'It is under way', standardSchema: RideCall })
  async call(
    @IdempotencyKey() key: string,
    @Bearer() token: string | undefined,
    @Param('id') id: string,
    @Body({ schema: NewCall }) { conversationId }: NewCall,
  ): Promise<RideCall> {
    const who = await whoAsksAboutARide(this.#sessions, token);
    await this.#calls.call({ key, who }, idIn(id), conversationId);
    return this.#show(who, id);
  }

  @Post('calls/:id/rings')
  @HttpCode(204)
  @ForPhones()
  @OneRide()
  @ApiOperation({
    operationId: 'callRings',
    description: 'From the phone that is called. Without it nobody was reached.',
  })
  @ApiResponse({ status: 204, description: 'The caller hears it' })
  async rings(
    @IdempotencyKey() _key: string,
    @Bearer() token: string | undefined,
    @Param('id') id: string,
  ): Promise<void> {
    await this.#calls.rings(await whoAsksAboutARide(this.#sessions, token), idIn(id));
  }

  @Post('calls/:id/answer')
  @HttpCode(200)
  @ForPhones()
  @OneRide()
  @ApiOperation({ operationId: 'answerCall' })
  @ApiResponse({ status: 200, description: 'Both can speak', standardSchema: RideCall })
  async answer(
    @IdempotencyKey() _key: string,
    @Bearer() token: string | undefined,
    @Param('id') id: string,
  ): Promise<RideCall> {
    const who = await whoAsksAboutARide(this.#sessions, token);
    const { rideId } = await this.#calls.answer(who, idIn(id));
    return this.#show(who, rideId);
  }

  @Post('calls/:id/refuse')
  @HttpCode(204)
  @ForPhones()
  @OneRide()
  @ApiOperation({ operationId: 'refuseCall', description: 'The caller reads that nobody answered.' })
  @ApiResponse({ status: 204, description: 'It rings no more' })
  async refuse(
    @IdempotencyKey() _key: string,
    @Bearer() token: string | undefined,
    @Param('id') id: string,
  ): Promise<void> {
    await this.#calls.end(await whoAsksAboutARide(this.#sessions, token), idIn(id), 'refused');
  }

  @Post('calls/:id/end')
  @HttpCode(204)
  @ForPhones()
  @OneRide()
  @ApiOperation({ operationId: 'endCall', description: 'Of both phones the first word counts.' })
  @ApiResponse({ status: 204, description: 'It has ended' })
  async end(
    @IdempotencyKey() _key: string,
    @Bearer() token: string | undefined,
    @Param('id') id: string,
    @Body({ schema: EndedCall }) { how }: EndedCall,
  ): Promise<void> {
    await this.#calls.end(await whoAsksAboutARide(this.#sessions, token), idIn(id), how);
  }

  @Post('calls/:id/signals')
  @HttpCode(204)
  @ForPhones()
  @OneRide()
  @ApiOperation({
    operationId: 'signalInCall',
    description: 'What the other phone needs to connect. Addresses of this phone are left out here.',
  })
  @ApiResponse({ status: 204, description: 'The other phone gets what it may know of it' })
  async signal(
    @IdempotencyKey() key: string,
    @Bearer() token: string | undefined,
    @Param('id') id: string,
    @Body({ schema: NewSignal }) signal: NewSignal,
  ): Promise<void> {
    const who = await whoAsksAboutARide(this.#sessions, token);
    await this.#calls.signal({ key, who }, idIn(id), signal);
  }

  /** A request that is repeated does nothing again, so whether the ride is still theirs is looked at here. */
  async #show({ id, side }: PhonePerson, rideId: string): Promise<RideCall> {
    const ride = await this.#database
      .selectFrom('rides as r')
      .select(callOf(side).as('call'))
      .where('r.id', '=', rideId)
      .where(side === 'customer' ? 'r.customer_id' : 'r.captain_id', '=', id)
      .executeTakeFirst();
    if (!ride) throw noChat();
    const shown = callFor(ride.call, side);
    // The captain has left the ride at this very moment.
    if (!shown) throw over();
    return shown;
  }
}
