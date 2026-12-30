import { Controller, Get, HttpCode, Inject, Param, Post, Query } from '@nestjs/common';
import { ApiOperation, ApiParam, ApiQuery, ApiResponse } from '@nestjs/swagger';
import { idIn } from '../captains/shapes.ts';
import { Database } from '../database/database.ts';
import { IdempotencyKey } from '../http/idempotency-key.ts';
import { PhoneSessions } from '../phone/sessions.ts';
import { onceForPhone } from '../rides/once.ts';
import { Bearer, ForPhones, personIn } from '../rides/person.ts';
import { Page } from './agent.controller.ts';
import { captainMoneyOf, shopsOf } from './captain-money.ts';
import { Earnings, EarningsQuery, earningsOf } from './commission.ts';
import { type Answer, answer } from './handovers.ts';
import { Balance, CaptainMoney, Shops } from './shapes.ts';
import { balanceStatement } from './statement.ts';

const OneId = () => ApiParam({ name: 'id', schema: { type: 'string', format: 'uuid' } });
type Token = string | undefined;

/** The money of a captain, also of one who is suspended (CAP-14). */
@Controller('v1/captain')
export class CaptainMoneyController {
  readonly #database: Database;
  readonly #sessions: PhoneSessions;

  constructor(@Inject(Database) database: Database, @Inject(PhoneSessions) sessions: PhoneSessions) {
    this.#database = database;
    this.#sessions = sessions;
  }

  @Get('balance')
  @ForPhones()
  @ApiOperation({ operationId: 'readBalance' })
  @ApiQuery({ name: 'before', required: false, type: String, description: '`next` of the page before' })
  @ApiResponse({ status: 200, description: 'Everything that came in and went out', standardSchema: Balance })
  async balance(@Bearer() token: Token, @Query({ schema: Page }) { before }: Page): Promise<Balance> {
    return balanceStatement(this.#database, await personIn(this.#sessions, token, 'captain'), before);
  }

  @Get('earnings')
  @ForPhones()
  @ApiOperation({ operationId: 'readEarnings' })
  @ApiQuery({ name: 'period', enum: ['day', 'week', 'month'] })
  @ApiQuery({ name: 'at', required: false, schema: { type: 'string', format: 'date' } })
  @ApiResponse({
    status: 200,
    description: 'What rides brought, and what of it stayed',
    standardSchema: Earnings,
  })
  async earnings(
    @Bearer() token: Token,
    @Query({ schema: EarningsQuery }) query: EarningsQuery,
  ): Promise<Earnings> {
    return earningsOf(this.#database, await personIn(this.#sessions, token, 'captain'), query);
  }

  @Get('agents')
  @ForPhones()
  @ApiOperation({ operationId: 'readShops' })
  @ApiResponse({ status: 200, description: 'Where a captain pays cash in', standardSchema: Shops })
  async shops(@Bearer() token: Token): Promise<Shops> {
    await personIn(this.#sessions, token, 'captain');
    return shopsOf(this.#database);
  }

  @Post('handovers/:id/confirm')
  @HttpCode(200)
  @OneId()
  @ForPhones()
  @ApiOperation({ operationId: 'confirmHandover' })
  @ApiResponse({ status: 200, description: 'The balance has it', standardSchema: CaptainMoney })
  confirm(@IdempotencyKey() key: string, @Bearer() token: Token, @Param('id') id: string) {
    return this.#say(key, token, id, 'confirm');
  }

  @Post('handovers/:id/decline')
  @HttpCode(200)
  @OneId()
  @ForPhones()
  @ApiOperation({ operationId: 'declineHandover' })
  @ApiResponse({ status: 200, description: 'Nothing was posted', standardSchema: CaptainMoney })
  decline(@IdempotencyKey() key: string, @Bearer() token: Token, @Param('id') id: string) {
    return this.#say(key, token, id, 'decline');
  }

  async #say(key: string, token: Token, id: string, said: Answer): Promise<CaptainMoney> {
    const captainId = await personIn(this.#sessions, token, 'captain');
    const request = { key, personId: captainId, asked: { handover: id, said } };
    await onceForPhone(this.#database, request, (trx) => answer(trx, idIn(id), { captainId }, said));
    return captainMoneyOf(this.#database, captainId);
  }
}
