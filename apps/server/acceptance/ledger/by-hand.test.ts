// S-004, AC-8 to AC-10: the limit for entries by hand, and settings with their history.
import { randomUUID } from 'node:crypto';
import pg from 'pg';
import { afterAll, beforeAll, describe, expect, test } from 'vitest';
import {
  balanceOf,
  type OwnedAccount,
  postCommission,
  postManualAdjustment,
  postReversal,
} from '../../src/ledger/ledger.ts';
import { changeSetting, settingAt } from '../../src/settings/settings.ts';
import { captain, NO_RIGHT, outcomes, request, ride, startWorld, supportCase, type World } from './world.ts';

let world: World;
beforeAll(async () => {
  world = await startWorld();
});
afterAll(() => world?.close());

const credit = (
  account: OwnedAccount,
  amount: number,
  supportId: string,
  { approverId, reason = 'Goodwill' }: { approverId?: string; reason?: string } = {},
) =>
  world.post((trx) =>
    postManualAdjustment(trx, request(), {
      supportCaseId: randomUUID(),
      account,
      amount,
      supportId,
      approverId,
      reason,
    }),
  );
const charge = async (account: ReturnType<typeof captain>, price: number) =>
  (await world.post((trx) =>
    postCommission(trx, request(), { source: ride(), payer: account, price, rate: 1000 }),
  )) as string;
const reverse = (entryId: string, maker: 'system' | { supportId: string }, reason = 'Did not take place') =>
  world.post((trx) => postReversal(trx, request(), { entryId, source: supportCase(), maker, reason }));

const NEEDS_SECOND = { code: 'second_person_required' };
const REFUSED = { code: 'validation_failed' };

describe('AC-8: the limit of 200 SYP', () => {
  test('MON-15 one person alone may credit exactly 200 SYP', async () => {
    const account = captain();
    await credit(account, 200_00, randomUUID());
    expect(await balanceOf(world.db, account)).toBe(200_00);
  });

  test('MON-15 200.01 SYP needs a second person, and passes with one', async () => {
    const [account, person] = [captain(), randomUUID()];
    const before = await world.saved();
    await expect(credit(account, 200_01, person)).rejects.toMatchObject(NEEDS_SECOND);
    expect(await world.saved()).toEqual(before);
    await credit(account, 200_01, person, { approverId: randomUUID() });
    expect(await balanceOf(world.db, account)).toBe(200_01);
  });

  test('MON-15 150 and then 60 SYP on one account on one day are not a way around it', async () => {
    const [account, person] = [captain(), randomUUID()];
    await credit(account, 150_00, person);
    await expect(credit(account, 60_00, person)).rejects.toMatchObject(NEEDS_SECOND);
    // Taking away counts like giving (D-036).
    await expect(credit(account, -60_00, person)).rejects.toMatchObject(NEEDS_SECOND);
    expect(await balanceOf(world.db, account)).toBe(150_00);

    await credit(account, 60_00, person, { approverId: randomUUID() });
    // What was approved uses up nothing of what the person may do alone.
    await credit(account, 50_00, person);
    expect(await balanceOf(world.db, account)).toBe(260_00);
    // Another account and another person have a limit of their own.
    await credit(captain(), 200_00, person);
    await credit(account, 200_00, randomUUID());
  });

  test('MON-15 a reversal by a person counts together with adjustments', async () => {
    const [account, person] = [captain(), randomUUID()];
    const large = await charge(account, 2_010_00);
    const small = await charge(account, 1_500_00);
    await expect(reverse(large, { supportId: person })).rejects.toMatchObject(NEEDS_SECOND);
    await reverse(small, { supportId: person });
    await expect(credit(account, 60_00, person)).rejects.toMatchObject(NEEDS_SECOND);
  });

  test('MON-15 nobody approves their own entry, whatever its amount', async () => {
    const [account, person] = [captain(), randomUUID()];
    const before = await world.saved();
    for (const amount of [10_00, 500_00]) {
      await expect(credit(account, amount, person, { approverId: person })).rejects.toMatchObject(REFUSED);
    }
    expect(await world.saved()).toEqual(before);
  });

  test('INV-9 an entry by hand without a reason is refused', async () => {
    const [account, person] = [captain(), randomUUID()];
    const charged = await charge(account, 100_00);
    const before = await world.saved();
    for (const reason of ['', '   ']) {
      await expect(credit(account, 10_00, person, { reason })).rejects.toMatchObject(REFUSED);
      await expect(reverse(charged, { supportId: person }, reason)).rejects.toMatchObject(REFUSED);
      await expect(reverse(charged, 'system', reason)).rejects.toMatchObject(REFUSED);
    }
    expect(await world.saved()).toEqual(before);
  });
});

describe('AC-9: the same moment and midnight', () => {
  test('MON-15 of two credits of 150 SYP at the same moment, one succeeds', async () => {
    const [account, person] = [captain(), randomUUID()];
    const { succeeded, refused } = await outcomes([
      credit(account, 150_00, person),
      credit(account, 150_00, person),
    ]);
    expect(succeeded.length).toBe(1);
    expect(refused).toEqual(['second_person_required']);
    expect(await balanceOf(world.db, account)).toBe(150_00);
  });

  test.each([
    ['23:59 yesterday', `- interval '1 minute'`, true],
    ['00:00 today', '', false],
  ])('MON-15 after 150 SYP at %s in Syria, another 150 SYP alone', async (_, moved, passes) => {
    const [account, person] = [captain(), randomUUID()];
    const first = await credit(account, 150_00, person);
    // Moved as the owner of the tables, because no function accepts "now" from outside.
    await world.nawaina.query(
      `update ledger_entries set posted_at =
         (date_trunc('day', now() at time zone 'Asia/Damascus') ${moved}) at time zone 'Asia/Damascus'
       where id = $1`,
      [first],
    );
    const second = credit(account, 150_00, person);
    if (passes) await second;
    else await expect(second).rejects.toMatchObject(NEEDS_SECOND);
    expect(await balanceOf(world.db, account)).toBe(passes ? 300_00 : 150_00);
  });

  test('D-031 the system takes back 5,000 SYP without an approver', async () => {
    const account = captain();
    await reverse(await charge(account, 50_000_00), 'system');
    expect(await balanceOf(world.db, account)).toBe(0);
  });
});

describe('AC-10: settings and their history', () => {
  const change = (value: number, effectiveAt?: Date) =>
    changeSetting(world.db, {
      name: 'manualEntryLimit',
      value,
      effectiveAt,
      madeBy: randomUUID(),
      reason: 'Tried in a test',
    });
  const limitAt = (moment?: Date) => settingAt(world.db, 'manualEntryLimit', moment);
  /** A moment of the Syrian clock, some days from now. */
  const syria = async (days: number, time: string) => {
    const [row] = await world.nawaina.query<{ moment: Date }>(
      `select ((now() at time zone 'Asia/Damascus')::date + $1::int + $2::time)
         at time zone 'Asia/Damascus' as moment`,
      [days, time],
    );
    return row?.moment as Date;
  };

  test('MON-15 the starting value is 200 SYP and has always been in effect', async () => {
    expect(await limitAt()).toBe(200_00);
    expect(await limitAt(new Date('2020-01-01T00:00:00Z'))).toBe(200_00);
  });

  test('MON-5 a change at midnight counts from midnight, today and a year later', async () => {
    await change(300_00, await syria(1, '00:00'));
    const [before, after] = [await syria(0, '23:50'), await syria(1, '00:20')];
    expect(await limitAt(before)).toBe(200_00);
    expect(await limitAt(after)).toBe(300_00);

    // A year passes: everything that was saved is a year older.
    const YEAR = `interval '365 days'`;
    await world.nawaina.query(
      `update setting_changes set saved_at = saved_at - ${YEAR}, effective_at = effective_at - ${YEAR}`,
    );
    await change(250_00);
    const yearAgo = (moment: Date) => new Date(moment.getTime() - 365 * 24 * 3_600_000);
    expect(await limitAt(yearAgo(before))).toBe(200_00);
    expect(await limitAt(yearAgo(after))).toBe(300_00);
    expect(await limitAt()).toBe(250_00);
  });

  test('MON-15 the limit that is in effect is the one that counts', async () => {
    const [account, person] = [captain(), randomUUID()];
    await change(400_00);
    await credit(account, 400_00, person);
    await expect(credit(account, 1, person)).rejects.toMatchObject(NEEDS_SECOND);
  });

  test('MON-5 a change in the past is refused', async () => {
    const minuteAgo = new Date(Date.now() - 60_000);
    const [then, now] = [await limitAt(minuteAgo), await limitAt()];
    await expect(change(100_00, minuteAgo)).rejects.toMatchObject(REFUSED);
    expect(await limitAt(minuteAgo)).toBe(then);
    expect(await limitAt()).toBe(now);
  });

  test('a change announced for Friday still counts on Saturday after one for Wednesday was saved', async () => {
    const [wednesday, friday] = [await syria(8, '00:00'), await syria(10, '00:00')];
    await change(700_00, friday);
    await change(600_00, wednesday);
    expect(await limitAt(await syria(8, '12:00'))).toBe(600_00);
    expect(await limitAt(await syria(11, '12:00'))).toBe(700_00);
    // Withdrawn: of two for the same moment, the one that was saved later counts.
    await change(600_00, friday);
    expect(await limitAt(await syria(11, '12:00'))).toBe(600_00);
  });

  test.each([-1, 0.5, Number.NaN])('MON-2 a limit of %d minor units is refused', async (value) => {
    const before = await limitAt();
    await expect(change(value)).rejects.toMatchObject(REFUSED);
    expect(await limitAt()).toBe(before);
  });

  test.each([
    'update setting_changes set value = value',
    'delete from setting_changes',
    // The time of saving is the clock of the database, or a change could be dated back.
    `insert into setting_changes (name, value, made_by, reason, saved_at, effective_at)
       values ('manualEntryLimit', '1', gen_random_uuid(), 'dated back', '2020-01-01', '2020-01-02')`,
  ])('INV-9 the role of the server cannot: %s', async (statement) => {
    const client = new pg.Client({ connectionString: world.nawaina.serverDatabaseUrl });
    await client.connect();
    try {
      await expect(client.query(statement)).rejects.toMatchObject({ code: NO_RIGHT });
    } finally {
      await client.end();
    }
  });
});
