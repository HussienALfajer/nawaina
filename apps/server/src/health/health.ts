import { Controller, Get, Inject, Module } from '@nestjs/common';
import { ApiExcludeController } from '@nestjs/swagger';
import { sql } from 'kysely';
import { Database } from '../database/database.ts';

/** For our own tools, so it has no version and is not in the contract. */
@ApiExcludeController()
@Controller('health')
export class HealthController {
  readonly #database: Database;

  constructor(@Inject(Database) database: Database) {
    this.#database = database;
  }

  @Get()
  async check(): Promise<{ status: 'ok' }> {
    await sql`select 1`.execute(this.#database);
    return { status: 'ok' };
  }
}

@Module({ controllers: [HealthController] })
export class HealthModule {}
