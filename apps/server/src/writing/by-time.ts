// What happens by the clock and not by a request: messages end after their days, and averages move at midnight. The
// database decides what is due, so a server that was off makes up for it at its start (AC-4, AC-10 of S-024).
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

const LOOK_EVERY_MS = 10_000;
const ERASE_EVERY_MS = 60 * 60_000;
const syrianDay = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Damascus' });

@Injectable()
export class ByTime implements OnApplicationBootstrap, OnModuleDestroy {
  readonly #database: Database;
  readonly #logger = new Logger('ByTime');
  #timer: NodeJS.Timeout | undefined;
  #running: Promise<void> | undefined;
  #erasedAt = Number.NEGATIVE_INFINITY;
  #day = '';

  constructor(@Inject(Database) database: Database) {
    this.#database = database;
  }

  /** The server answers only after it, or whoever asks at once reads the average of yesterday. */
  async onApplicationBootstrap(): Promise<void> {
    const look = () => {
      this.#running ??= this.#look().finally(() => {
        this.#running = undefined;
      });
    };
    await this.#guarded(() => this.#renewAverages());
    look();
    this.#timer = setInterval(look, LOOK_EVERY_MS);
  }

  async onModuleDestroy(): Promise<void> {
    clearInterval(this.#timer);
    await this.#running;
  }

  async #look(): Promise<void> {
    await this.#guarded(() => this.#renewAverages());
    await this.#guarded(() => this.#erase());
  }

  async #renewAverages(): Promise<void> {
    const { rows } = await sql<{ now: Date }>`select clock_timestamp() as now`.execute(this.#database);
    const day = syrianDay.format((rows[0] as { now: Date }).now);
    if (day === this.#day) return;
    await sql`select renew_rating_averages()`.execute(this.#database);
    this.#day = day;
  }

  async #erase(): Promise<void> {
    if (performance.now() - this.#erasedAt <= ERASE_EVERY_MS) return;
    const { rows } = await sql<{ erased: number }>`select erase_old_messages() as erased`.execute(
      this.#database,
    );
    const { rows: gone } = await sql<{
      erased: number;
    }>`select erase_what_is_left_of_the_gone() as erased`.execute(this.#database);
    this.#erasedAt = performance.now();
    if (gone[0]?.erased) this.#logger.log({ message: 'Kept numbers were erased by time', ...gone[0] });
    if (rows[0]?.erased) this.#logger.log({ message: 'Messages were erased by time', ...rows[0] });
  }

  async #guarded(work: () => Promise<void>): Promise<void> {
    try {
      await work();
    } catch (error) {
      if (isDatabaseUnavailable(error)) return;
      const { name, message: reason, stack } = error instanceof Error ? error : new Error(String(error));
      this.#logger.error({ code: 'by_time_failed', name, reason, stack });
    }
  }
}
