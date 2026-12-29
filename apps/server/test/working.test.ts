// What the reviews of S-018 found, so that it stays repaired.
import { randomUUID } from 'node:crypto';
import type { TestEnvironment } from '@nawaina/test-environment';
import { dayFromNow, fadi, good, office } from '@nawaina/test-environment/captains';
import type { Staff } from '@nawaina/test-environment/staff';
import {
  anotherCar,
  carChangeOf,
  endsIn,
  expiringOf,
  judge,
  newWorking,
  sendNewer,
  suspend,
  type Working,
} from '@nawaina/test-environment/working';
import { afterAll, beforeAll, expect, test, vi } from 'vitest';
import { startWorkingOffice } from '../acceptance/captains/world.ts';
import { Erasing } from '../src/captains/erasing.ts';
import { Database } from '../src/database/database.ts';

let nawaina: TestEnvironment;
let reviewer: Staff;
let close: () => Promise<void>;
beforeAll(async () => {
  ({ nawaina, reviewer, close } = await startWorkingOffice());
});
afterAll(() => close?.());

const warnBefore = (days: number[]) =>
  nawaina.query(
    `insert into setting_changes (name, value, made_by, reason)
     values ('documentWarningDays', $1::jsonb, $2, 'a test')`,
    [JSON.stringify(days), randomUUID()],
  );

const acceptNewer = async (captain: Working, kind: 'insurance' | 'drivingLicence') => {
  await sendNewer(nawaina, captain, kind);
  const paper = (await expiringOf(nawaina, reviewer, captain)).find((one) => one.kind === kind);
  const date = await dayFromNow(nawaina, 365);
  return good(await judge(nawaina, reviewer, paper?.newer ?? { id: null, version: null }, { date }));
};

test('AC-9 only the paper that a suspension was for asks whether the captain comes back', async () => {
  const [forMoney, forLicence] = [await newWorking(nawaina, reviewer), await newWorking(nawaina, reviewer)];
  good(await suspend(nawaina, reviewer, forMoney));
  expect(await acceptNewer(forMoney, 'insurance')).toMatchObject({ suspension: null });

  good(await suspend(nawaina, reviewer, forLicence, 'انتهت رخصة القيادة.', 'drivingLicence'));
  expect(await acceptNewer(forLicence, 'insurance')).toMatchObject({ suspension: null });
  expect(await acceptNewer(forLicence, 'drivingLicence')).toMatchObject({
    suspension: { paper: 'drivingLicence' },
  });

  // The insurance of a car that the captain does not drive yet settles nothing.
  const waits = await newWorking(nawaina, reviewer);
  good(await suspend(nawaina, reviewer, waits, 'انتهى تأمين سيارتك.', 'insurance'));
  await anotherCar(nawaina, reviewer, waits, { ...fadi().car, isOwn: true }, { accepts: false });
  const insurance = (await carChangeOf(nawaina, reviewer, waits)).papers.find(
    ({ kind }) => kind === 'insurance',
  );
  const date = await dayFromNow(nawaina, 365);
  expect(
    good(await judge(nawaina, reviewer, insurance ?? { id: null, version: null }, { date })),
  ).toMatchObject({ suspension: null });
});

test('CAP-20 the panel hears from the server which papers end soon, and when the app warns', async () => {
  const captain = await newWorking(nawaina, reviewer);
  await endsIn(nawaina, captain, 'drivingLicence', 45);
  const licence = async () =>
    good<{ papers: { kind: string }[] }>(
      await office(nawaina, reviewer, 'GET', `captains/${captain.id}/history`),
    ).papers.find(({ kind }) => kind === 'drivingLicence');
  expect(await licence()).toMatchObject({ daysLeft: 45, endsSoon: false });
  await warnBefore([60, 7, 1]);
  try {
    expect(await licence()).toMatchObject({ daysLeft: 45, endsSoon: true });
    expect(good(await office(nawaina, reviewer, 'GET', 'expiring'))).toMatchObject({
      ...{ warnsBefore: [60, 7, 1], today: await dayFromNow(nawaina, 0) },
    });
  } finally {
    await warnBefore([30, 7, 1]);
  }
});

test('AC-10 another car that was sent waits as long as an application that was sent', async () => {
  const captain = await newWorking(nawaina, reviewer);
  const { id } = await anotherCar(
    ...([nawaina, reviewer, captain, { ...fadi().car, isOwn: true }] as const),
    { accepts: false },
  );
  const age = (days: number) =>
    nawaina.query(
      'update car_changes set changed_at = clock_timestamp() - make_interval(days => $2) where id = $1',
      [id, days],
    );
  const papers = async () =>
    (await nawaina.query('select from documents where car_change_id = $1', [id])).length;
  vi.stubEnv('DATABASE_URL', nawaina.serverDatabaseUrl);
  // Only the hourly clock is ours. The database keeps its own.
  vi.useFakeTimers({ toFake: ['setInterval', 'clearInterval'] });
  const database = new Database();
  const erasing = new Erasing(database);
  try {
    erasing.onApplicationBootstrap();
    await age(89);
    vi.advanceTimersByTime(3_600_000);
    await new Promise((done) => setTimeout(done, 300));
    expect(await papers()).toBeGreaterThan(0);
    await age(91);
    vi.advanceTimersByTime(3_600_000);
    await expect.poll(papers, { timeout: 5_000 }).toBe(0);
  } finally {
    erasing.onApplicationShutdown();
    vi.useRealTimers();
    vi.unstubAllEnvs();
    await database.destroy();
  }
});
