import {
  Inject,
  Injectable,
  Logger,
  type OnApplicationBootstrap,
  type OnModuleDestroy,
} from '@nestjs/common';
import { sql } from 'kysely';
import { Database } from '../database/database.ts';
import { isDatabaseUnavailable } from '../database/is-database-unavailable.ts';

/** "Within an hour" also when a look comes just before somebody passes a threshold. */
const LOOK_EVERY_MS = 15 * 60_000;

/** F081: looks for the patterns. The database does all of it, in one transaction, and only writes signals. */
@Injectable()
export class Looking implements OnApplicationBootstrap, OnModuleDestroy {
  readonly #database: Database;
  readonly #logger = new Logger('Signals');
  #timer: NodeJS.Timeout | undefined;
  #running: Promise<void> | undefined;

  constructor(@Inject(Database) database: Database) {
    this.#database = database;
  }

  onApplicationBootstrap(): void {
    const look = () => {
      this.#running ??= this.#look().finally(() => {
        this.#running = undefined;
      });
    };
    look();
    this.#timer = setInterval(look, LOOK_EVERY_MS);
  }

  async onModuleDestroy(): Promise<void> {
    clearInterval(this.#timer);
    await this.#running;
  }

  async #look(): Promise<void> {
    try {
      const { rows } = await sql<{ written: number }>`select look_for_signals() as written`.execute(
        this.#database,
      );
      if (rows[0]?.written) this.#logger.log({ message: 'New signals', ...rows[0] });
    } catch (error) {
      if (isDatabaseUnavailable(error)) return;
      const { message: reason, stack } = error instanceof Error ? error : new Error(String(error));
      this.#logger.error({ code: 'signals_failed', reason, stack });
    }
  }
}
