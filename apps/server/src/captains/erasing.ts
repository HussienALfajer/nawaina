import {
  Inject,
  Injectable,
  Logger,
  type OnApplicationBootstrap,
  type OnApplicationShutdown,
} from '@nestjs/common';
import { sql } from 'kysely';
import { Database } from '../database/database.ts';
import { numbersNow } from '../settings/settings.ts';
import { emptyApplication } from './applications.ts';

const EVERY_MS = 60 * 60_000;

/**
 * INV-12 and D-065: rejected applications, drafts and those that nobody touches are erased after their days.
 * Everything that is due, whenever this runs, so days without a server change nothing.
 */
@Injectable()
export class Erasing implements OnApplicationBootstrap, OnApplicationShutdown {
  readonly #database: Database;
  readonly #logger = new Logger('Erasing');
  #timer: NodeJS.Timeout | undefined;

  constructor(@Inject(Database) database: Database) {
    this.#database = database;
  }

  onApplicationBootstrap(): void {
    this.#timer = setInterval(() => void this.#eraseWhatIsDue(), EVERY_MS).unref();
    void this.#eraseWhatIsDue();
  }

  onApplicationShutdown(): void {
    clearInterval(this.#timer);
  }

  async #eraseWhatIsDue(): Promise<void> {
    try {
      const days = await numbersNow(this.#database, 'draftKeptDays', 'sentKeptDays', 'rejectedKeptDays');
      const isDue = sql<boolean>`case state
        when 'draft' then changed_at < clock_timestamp() - make_interval(days => ${days.draftKeptDays})
        when 'sent' then changed_at < clock_timestamp() - make_interval(days => ${days.sentKeptDays})
        when 'rejected' then decided_at < clock_timestamp() - make_interval(days => ${days.rejectedKeptDays})
        else false end`;
      const due = await this.#database.selectFrom('applications').select('id').where(isDue).execute();
      let erased = 0;
      for (const { id } of due) {
        // One by one, so that one that cannot be erased keeps none of the others.
        await this.#database
          .transaction()
          .execute(async (trx) => {
            const still = await trx
              .selectFrom('applications')
              .select('id')
              .where('id', '=', id)
              .where(isDue)
              // Somebody works on it at this moment, or another server erases it.
              .forUpdate()
              .skipLocked()
              .executeTakeFirst();
            if (!still) return;
            await emptyApplication(trx, id);
            erased += 1;
          })
          .catch((error: unknown) => this.#failed(error));
      }
      if (erased > 0) this.#logger.log({ message: 'Applications were erased by time', erased });
    } catch (error) {
      this.#failed(error);
    }
  }

  #failed(error: unknown): void {
    const reason = error instanceof Error ? error.message : String(error);
    this.#logger.error({ code: 'erasing_failed', reason });
  }
}
