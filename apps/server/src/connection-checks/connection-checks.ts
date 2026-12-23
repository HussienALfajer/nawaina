// Scaffolding that proves the chain from an application to the database. The first slice of M1.1
// removes it (docs/backlog.md).
import { Body, Controller, Inject, Injectable, Module, Post, Res } from '@nestjs/common';
import { ApiOperation, ApiResponse } from '@nestjs/swagger';
import type { Response } from 'express';
import { z } from 'zod';
import { Database } from '../database/database.ts';
import { IdempotencyKey } from '../http/idempotency-key.ts';
import { Problem, ProblemError } from '../http/problem.ts';

const App = z.enum(['customer', 'captain', 'customer-web', 'office', 'admin']);
type App = z.infer<typeof App>;

const NewConnectionCheck = z.object({ app: App }).meta({ id: 'NewConnectionCheck' });
type NewConnectionCheck = z.infer<typeof NewConnectionCheck>;

const ConnectionCheck = z
  .object({ id: z.uuid(), number: z.int(), app: App, receivedAt: z.iso.datetime() })
  .meta({ id: 'ConnectionCheck' });
type ConnectionCheck = z.infer<typeof ConnectionCheck>;

@Injectable()
export class ConnectionChecks {
  readonly #database: Database;

  constructor(@Inject(Database) database: Database) {
    this.#database = database;
  }

  /** INV-11: whoever repeats a key gets the record of the first request. */
  async save(key: string, app: App): Promise<{ created: boolean; check: ConnectionCheck }> {
    const inserted = await this.#database
      .insertInto('connection_checks')
      .values({ idempotency_key: key, app })
      .onConflict((conflict) => conflict.column('idempotency_key').doNothing())
      .returningAll()
      .executeTakeFirst();
    // The loser of a race gets no row back, and only after the winner has committed.
    const record =
      inserted ??
      (await this.#database
        .selectFrom('connection_checks')
        .selectAll()
        .where('idempotency_key', '=', key)
        .executeTakeFirstOrThrow());
    if (record.app !== app) {
      throw new ProblemError(409, 'idempotency_key_reused', 'This key was used for another request');
    }
    const { id, number, received_at } = record;
    return {
      created: inserted !== undefined,
      check: { id, number, app, receivedAt: received_at.toISOString() },
    };
  }
}

@Controller('v1/connection-checks')
export class ConnectionChecksController {
  readonly #checks: ConnectionChecks;

  constructor(@Inject(ConnectionChecks) checks: ConnectionChecks) {
    this.#checks = checks;
  }

  @Post()
  @ApiOperation({ operationId: 'createConnectionCheck' })
  @ApiResponse({ status: 201, description: 'Saved', standardSchema: ConnectionCheck })
  @ApiResponse({ status: 200, description: 'Saved earlier under this key', standardSchema: ConnectionCheck })
  @ApiResponse({ status: 'default', description: 'Refused or failed', standardSchema: Problem })
  async create(
    @IdempotencyKey() key: string,
    @Body({ schema: NewConnectionCheck }) { app }: NewConnectionCheck,
    @Res({ passthrough: true }) response: Response,
  ): Promise<ConnectionCheck> {
    const { created, check } = await this.#checks.save(key, app);
    response.status(created ? 201 : 200);
    return check;
  }
}

@Module({ controllers: [ConnectionChecksController], providers: [ConnectionChecks] })
export class ConnectionChecksModule {}
