import { Logger, Module, type OnApplicationBootstrap, type OnApplicationShutdown } from '@nestjs/common';
import { requiredSetting } from '../environment.ts';
import { checkLedger, connectForCheck } from './check.ts';

/** How often a server asks whether the check of the day was made. */
const ASK_EVERY_MS = 5 * 60_000;

/**
 * One check a day, due at 03:00 Syrian time. Asking again and again, instead of waiting for that
 * moment, makes up for a check that was missed: the server was down, or the database was (INV-11).
 */
const IS_DUE = `
  select not exists (
    select from ledger_checks where started_at >=
      date_trunc('day', now() - interval '3 hours', 'Asia/Damascus') + interval '3 hours'
  ) as due`;

export class DailyLedgerCheck implements OnApplicationBootstrap, OnApplicationShutdown {
  readonly #logger = new Logger('Ledger');
  #timer: NodeJS.Timeout | undefined;

  onApplicationBootstrap(): void {
    this.#timer = setInterval(() => void this.#checkWhenDue(), ASK_EVERY_MS).unref();
    void this.#checkWhenDue();
  }

  onApplicationShutdown(): void {
    clearInterval(this.#timer);
  }

  async #checkWhenDue(): Promise<void> {
    try {
      const client = await connectForCheck(requiredSetting('DATABASE_URL'));
      try {
        // Two servers make one check: the second finds the lock taken, or the result saved. The lock
        // ends with the connection.
        const { rows: locks } = await client.query(
          `select pg_try_advisory_lock(hashtext('ledger_checks')) as mine`,
        );
        if (!locks[0].mine) return;
        const { rows } = await client.query(IS_DUE);
        if (!rows[0].due) return;

        const { startedAt, endedAt, accounts, entries, differences } = await checkLedger(client);
        await client.query(
          `insert into ledger_checks (started_at, ended_at, accounts, entries, differences)
           values ($1, $2, $3, $4, $5)`,
          [startedAt, endedAt, accounts, entries, JSON.stringify(differences)],
        );
        if (differences.length > 0) this.#logger.error({ code: 'ledger_difference', differences });
        else this.#logger.log({ message: 'The ledger is right', accounts, entries });
      } finally {
        await client.end();
      }
    } catch (error) {
      const reason = error instanceof Error ? error.message : String(error);
      this.#logger.error({ code: 'ledger_check_failed', reason });
    }
  }
}

@Module({ providers: [DailyLedgerCheck] })
export class LedgerModule {}
