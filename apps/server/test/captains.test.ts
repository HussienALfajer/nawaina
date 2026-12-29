// What the reviews of S-016 found, so that it stays repaired.
import { randomUUID } from 'node:crypto';
import type { TestEnvironment } from '@nawaina/test-environment';
import {
  acceptPapers,
  activate,
  codeOf,
  decide,
  fadi,
  good,
  office,
  openApplication,
  paperOf,
  prepare,
  step,
} from '@nawaina/test-environment/captains';
import { codeFor, enter } from '@nawaina/test-environment/phones';
import type { Staff } from '@nawaina/test-environment/staff';
import { afterAll, beforeAll, expect, test, vi } from 'vitest';
import { startOffice } from '../acceptance/captains/world.ts';
import { Erasing } from '../src/captains/erasing.ts';
import { Database } from '../src/database/database.ts';

let nawaina: TestEnvironment;
let reviewer: Staff;
beforeAll(async () => {
  ({ nawaina, reviewer } = await startOffice());
});
afterAll(() => nawaina?.close());

test('the code that opened an application never opens the account of the captain', async () => {
  const about = fadi();
  const code = await codeOf(nawaina, reviewer, about.number);
  const key = randomUUID();
  const body = { ...about, code, hasConsented: true };
  const { id } = good<{ id: string }>(await office(nawaina, reviewer, 'POST', 'applications', body, key));
  // The same request again, whose answer was lost, still finds the same application.
  expect(good(await office(nawaina, reviewer, 'POST', 'applications', body, key))).toMatchObject({ id });
  await acceptPapers(nawaina, reviewer, good(await office(nawaina, reviewer, 'GET', `applications/${id}`)));
  // Enough for the question here: a captain with this number.
  await nawaina.query(
    `insert into captains (number, first_name, last_name, vehicle_type, model, colour, plate)
       values ($1, 'فادي', 'سلوم', 'taxi', 'كيا ريو 2012', 'أصفر', $2)`,
    [about.number, about.car.plate],
  );
  for (const again of [key, randomUUID()]) {
    expect(await enter(nawaina, about.number, code, 'captain', again)).toMatchObject({
      ...{ status: 401, body: { code: 'code_expired' } },
    });
  }
  const own = await codeFor(nawaina, about.number, 'captain');
  expect((await enter(nawaina, about.number, own, 'captain')).status).toBeLessThan(300);
});

test('CAP-2 with another identity card the face is compared again', async () => {
  const ready = await prepare(nawaina, reviewer);
  const insurance = { reason: 'الصورة غير واضحة' };
  const kept = good<typeof ready>(await decide(nawaina, reviewer, paperOf(ready, 'insurance'), insurance));
  expect(kept).toMatchObject({ face: { by: 'جمال' } });
  const card = { reason: 'الاسم لا يطابق الهوية' };
  const lost = good<typeof ready>(await decide(nawaina, reviewer, paperOf(kept, 'identityCard'), card));
  expect(lost).toMatchObject({ face: null, carCheck: { by: 'جمال' } });
  const now = await acceptPapers(nawaina, reviewer, lost, ['insurance', 'identityCard']);
  expect(await activate(nawaina, reviewer, now)).toMatchObject({ status: 409 });
  const matched = good<typeof ready>(await step(nawaina, reviewer, ready.id, 'face', { isDone: true }));
  expect((await activate(nawaina, reviewer, matched)).status).toBeLessThan(300);
});

test('AC-10 what becomes due while the server runs is erased within the hour', async () => {
  const { id } = await openApplication(nawaina, reviewer);
  const state = async () =>
    (await nawaina.query<{ state: string }>('select state from applications where id = $1', [id]))[0]?.state;
  vi.stubEnv('DATABASE_URL', nawaina.serverDatabaseUrl);
  // Only the hourly clock is ours. The database keeps its own.
  vi.useFakeTimers({ toFake: ['setInterval', 'clearInterval'] });
  const database = new Database();
  const erasing = new Erasing(database);
  try {
    erasing.onApplicationBootstrap();
    await nawaina.query(`update applications set changed_at = now() - interval '89 days' where id = $1`, [
      id,
    ]);
    vi.advanceTimersByTime(3_600_000);
    await new Promise((done) => setTimeout(done, 300));
    expect(await state()).toBe('sent');
    await nawaina.query(`update applications set changed_at = now() - interval '91 days' where id = $1`, [
      id,
    ]);
    vi.advanceTimersByTime(3_600_000);
    await expect.poll(state, { timeout: 5_000 }).toBe('erased');
  } finally {
    erasing.onApplicationShutdown();
    vi.useRealTimers();
    vi.unstubAllEnvs();
    await database.destroy();
  }
});
