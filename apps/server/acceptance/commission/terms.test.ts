// S-021, AC-7 and AC-11: who changes what we take, and when it may begin. Sentence 15 of what the owner approved.
import { drive, setTerms, TERMS, type Terms } from '@nawaina/test-environment/commission';
import { type Answer, ask } from '@nawaina/test-environment/phones';
import { good } from '@nawaina/test-environment/rides';
import { openAccount, type Role, type Staff, send } from '@nawaina/test-environment/staff';
import { afterAll, beforeAll, beforeEach, expect, test } from 'vitest';
import { codeOf } from '../money/world.ts';
import { type CommissionWorld, startCommission } from './world.ts';

const DAY = 86_400_000;
const inDays = (days: number) => new Date(Date.now() + days * DAY);

let world: CommissionWorld;
let captain: Awaited<ReturnType<CommissionWorld['both']>>['captain'];
beforeAll(async () => {
  world = await startCommission();
  ({ captain } = await world.both());
}, 120_000);
afterAll(() => world?.close());
/** Nothing was ever announced. */
const forget = (terms: Partial<Terms> & { isFree?: boolean } = {}) =>
  world.nawaina
    .query(
      `begin; set local session_replication_role = replica;
       delete from commission_terms where starts_at > '-infinity'
         and not exists (select from ride_quotes where terms_id = commission_terms.id); commit;`,
    )
    .then(() => setTerms(world.nawaina, terms));
beforeEach(() => forget());

/** A line of terms, written past our code. What it says is what the database allows. */
const announce = (terms: Partial<Terms> & { isFree?: boolean }, startsAt: Date | null) => {
  const { rate, capRide, capDay, capMonth, margin, isFree = false } = { ...TERMS, ...terms };
  return world.nawaina.query<{ id: string }>(
    `insert into commission_terms (rate, cap_ride, cap_day, cap_month, margin, is_waived, starts_at, made_by, reason)
     values ($1, $2, $3, $4, $5, $6, coalesce($7, clock_timestamp()), $8, 'a test') returning id::text`,
    [rate, capRide, capDay, capMonth, margin, isFree, startsAt, world.owner.id],
  );
};
const takeBack = (id: string | undefined) =>
  world.nawaina.query(
    'update commission_terms set taken_back_at = clock_timestamp(), taken_back_by = $2 where id = $1',
    [id, world.owner.id],
  );

const panel = async (staff: Pick<Staff, 'cookie'>, method: string, path = '', body?: object) => {
  const answer = await send(world.nawaina, method, `admin/commission-terms${path}`, {
    ...{ cookie: staff.cookie },
    ...(body && { body }),
  });
  const text = await answer.text();
  return { status: answer.status, body: text ? JSON.parse(text) : {} } as Answer;
};
type Announced = { from: string; isFree: boolean; terms: Terms };
type Page = {
  terms: Terms;
  isFree: boolean;
  freeUntil: string | null;
  announced: Announced[];
  seen: number;
};
const page = async () => good(await panel(world.owner, 'GET')) as unknown as Page;
const change = async (terms: Partial<Terms>, seen?: number) =>
  panel(world.owner, 'POST', '', { ...TERMS, ...terms, seen: seen ?? (await page()).seen });
const read = async () =>
  good(await ask(world.nawaina, 'GET', 'captain/balance', { token: captain.token })) as unknown as {
    terms: Terms;
    announced: Announced[];
  };

test.each([
  ['a higher rate', { rate: 1_001 }],
  ['a higher cap per ride', { capRide: 100_01 }],
  ['a higher cap per day', { capDay: 200_01 }],
  ['a higher cap per month', { capMonth: 3_750_01 }],
  ['a smaller margin', { margin: 199_99 }],
  ['a lower rate with a higher cap', { rate: 500, capRide: 101_00 }],
])('AC-7 the database refuses %s in less than seven days', async (_, terms) => {
  expect(await codeOf(announce(terms, null))).toBe('NW001');
  expect(await codeOf(announce(terms, inDays(6.99)))).toBe('NW001');
  expect(await codeOf(announce(terms, inDays(7.01)))).toBe('nothing refused it');
});

test('AC-7 terms that cost less start at once, and none in the past', async () => {
  const less = { rate: 800, capRide: 80_00, capDay: 150_00, capMonth: 3_000_00, margin: 300_00 };
  expect(await codeOf(announce(less, inDays(-1)))).toBe('NW001');
  expect(await codeOf(announce(less, null))).toBe('nothing refused it');
  // What costs as much as before was never more, but it is more than now.
  expect(await codeOf(announce({}, inDays(1)))).toBe('NW001');
});

test('AC-7 a change is compared with what stands just before it, also when that is taken back', async () => {
  const [dear] = await announce({ rate: 1_500 }, inDays(8));
  // Less than 15%, so it needs no notice of its own. Without the 15% it would.
  await world.nawaina.query(`begin; set local session_replication_role = replica;
    update commission_terms set made_at = made_at - interval '7 days', starts_at = starts_at - interval '7 days'
      where id = '${dear?.id}'; commit;`);
  const [cheaper] = await announce({ rate: 1_200 }, inDays(2));
  expect(await codeOf(takeBack(dear?.id))).toBe('NW001');
  await takeBack(cheaper?.id);
  expect(await codeOf(takeBack(dear?.id))).toBe('nothing refused it');
});

test('AC-7 a free period never ends in less than seven days, nor before the latest end ever announced', async () => {
  await forget({ isFree: true });
  expect(await codeOf(announce({}, inDays(6)))).toBe('NW001');
  const [end] = await announce({}, inDays(30));
  expect(await codeOf(announce({}, inDays(20)))).toBe('NW001');
  await takeBack(end?.id);
  expect(await codeOf(announce({}, inDays(20)))).toBe('NW001');
  expect(await codeOf(announce({}, inDays(29.99)))).toBe('NW001');
  const [later] = await announce({}, inDays(40));
  expect(later?.id).toBeTruthy();
  await takeBack(later?.id);
  expect(await codeOf(announce({}, inDays(31)))).toBe('NW001');
  expect(await codeOf(announce({}, inDays(41)))).toBe('nothing refused it');
});

test('AC-7 nobody changes or deletes a line of terms, or takes one back that has begun', async () => {
  const [announced] = await announce({ rate: 1_200 }, inDays(8));
  for (const what of ['rate = 1', 'cap_day = 1', 'margin = 1', "starts_at = starts_at - interval '1 day'"]) {
    const changed = world.nawaina.query(`update commission_terms set ${what} where id = '${announced?.id}'`);
    expect(await codeOf(changed), what).not.toBe('nothing refused it');
  }
  expect(await codeOf(world.nawaina.query('delete from commission_terms'))).not.toBe('nothing refused it');
  const [now] = await world.nawaina.query<{ id: string }>(
    `select id::text from commission_terms where starts_at <= clock_timestamp() order by starts_at desc limit 1`,
  );
  expect(await codeOf(takeBack(now?.id))).toBe('NW001');
  await takeBack(announced?.id);
  expect(await codeOf(takeBack(announced?.id))).not.toBe('nothing refused it');
});

test('AC-7 captains read old and new until the start, and nothing after it was taken back', async () => {
  const answer = await change({ rate: 1_200, margin: 150_00 });
  expect(answer.status).toBe(200);
  const { terms, announced } = await read();
  expect(terms).toEqual(TERMS);
  expect(announced).toEqual([
    { from: expect.any(String), isFree: false, terms: { ...TERMS, rate: 1_200, margin: 150_00 } },
  ]);
  const from = Date.parse(announced[0]?.from ?? '');
  expect(from).toBeGreaterThanOrEqual(Date.now() + 7 * DAY - 60_000);
  expect(from).toBeLessThanOrEqual(Date.now() + 8 * DAY);
  // A date is what a captain reads, so it begins with one: at midnight in Syria.
  expect(new Date(from + 3 * 3_600_000).toISOString().slice(11)).toBe('00:00:00.000Z');
  expect((await page()).announced).toEqual(announced);

  // Until then everything goes on as before.
  const both = await world.both();
  await world.price(150_00);
  expect((await drive(world.nawaina, both)).receipt.amount).toBe(15_00);

  const { seen } = await page();
  expect((await panel(world.owner, 'POST', '/take-back', { seen })).status).toBe(200);
  expect((await read()).announced).toEqual([]);
  expect((await page()).announced).toEqual([]);
  expect((await page()).terms).toEqual(TERMS);
});

test('AC-7 terms that cost less start at once from the panel, and take the place of what was announced', async () => {
  good(await change({ rate: 1_200 }));
  good(await change({ rate: 800 }));
  expect(await page()).toMatchObject({ terms: { ...TERMS, rate: 800 }, announced: [] });
  expect(await read()).toMatchObject({ terms: { ...TERMS, rate: 800 }, announced: [] });
  // A second announcement takes the place of the first.
  good(await change({ rate: 900 }));
  good(await change({ rate: 1_100 }));
  expect((await read()).announced.map(({ terms }) => terms.rate)).toEqual([1_100]);
});

test('AC-7 the end of the free period is extended from the panel and never brought forward', async () => {
  await forget({ isFree: true });
  const dayIn = (days: number) =>
    new Date(Date.now() + 3 * 3_600_000 + days * DAY).toISOString().slice(0, 10);
  const until = async (days: number) =>
    panel(world.owner, 'POST', '/free-until', { day: dayIn(days), seen: (await page()).seen });
  expect(await page()).toMatchObject({ isFree: true, freeUntil: null, announced: [] });
  expect(await until(3)).toMatchObject({ status: 409, body: { code: 'terms_too_early' } });
  expect((await until(30)).status).toBe(200);
  // The last free day is free to its end.
  const { freeUntil } = await page();
  expect(new Date(Date.parse(freeUntil ?? '') + 3 * 3_600_000).toISOString()).toBe(
    `${dayIn(31)}T00:00:00.000Z`,
  );
  expect(await until(20)).toMatchObject({ status: 409, body: { code: 'terms_too_early' } });
  expect((await until(60)).status).toBe(200);
  expect(await until(59)).toMatchObject({ status: 409, body: { code: 'terms_too_early' } });
  expect((await read()).announced).toMatchObject([{ isFree: false, terms: TERMS }]);
});

test('AC-7 new terms during the free period keep its end, and count from it on', async () => {
  await forget({ isFree: true });
  const day = new Date(Date.now() + 30 * DAY).toISOString().slice(0, 10);
  good(await panel(world.owner, 'POST', '/free-until', { day, seen: (await page()).seen }));
  const { freeUntil } = await page();
  good(await change({ rate: 800 }));
  expect(await page()).toMatchObject({ isFree: true, freeUntil, terms: { rate: 800 } });
  expect((await read()).announced).toEqual([
    { from: freeUntil, isFree: false, terms: { ...TERMS, rate: 800 } },
  ]);
  good(await change({ rate: 1_100 }));
  const { announced } = await read();
  // First the rate, which counts only for what it would have been, then the end.
  expect(announced.map(({ isFree, terms }) => [isFree, terms.rate])).toEqual([
    [true, 1_100],
    [false, 1_100],
  ]);
  expect(announced[1]?.from).toBe(freeUntil);
});

test('AC-7 cheaper terms cannot be taken back when captains would read less than a week before that they pay more', async () => {
  await forget({ isFree: true });
  // Announced nine days ago: 12% with a lower cap of a ride, for a free period that ends in three days.
  await world.nawaina.query(`begin; set local session_replication_role = replica;
    insert into commission_terms (rate, cap_ride, cap_day, cap_month, margin, is_waived, starts_at, made_at, reason)
      select 1200, 8000, 20000, 375000, 20000, waived, clock_timestamp() + days * interval '1 day',
        clock_timestamp() - interval '9 days', 'a test' from (values (true, 2), (false, 3)) as line (waived, days);
    commit;`);
  const { seen } = await page();
  // Not that somebody else changed something meanwhile, which would be said for ever.
  expect(await panel(world.owner, 'POST', '/take-back', { seen })).toMatchObject({
    status: 409,
    body: { code: 'terms_too_early' },
  });
});

test('AC-7 a page that has not seen the last change does not write over it', async () => {
  const { seen } = await page();
  good(await change({ rate: 900 }, seen));
  expect(await change({ rate: 800 }, seen)).toMatchObject({
    status: 409,
    body: { code: 'transition_refused' },
  });
  expect((await page()).terms.rate).toBe(900);
});

test('AC-7 values outside what the owner may choose are refused', async () => {
  for (const wrong of [
    { rate: 3_001 },
    { rate: -1 },
    { rate: 10.5 },
    { capRide: 100_000_01 },
    { capDay: -1 },
    { margin: 100_000_01 },
  ]) {
    expect((await change(wrong)).status, JSON.stringify(wrong)).toBe(400);
    expect(await codeOf(announce(wrong as Partial<Terms>, inDays(9))), JSON.stringify(wrong)).toMatch(/^2/);
  }
});

test('AC-7 the log says who announced and who took back, and what it was before', async () => {
  good(await change({ rate: 1_200 }));
  good(await panel(world.owner, 'POST', '/take-back', { seen: (await page()).seen }));
  const lines = await world.nawaina.query<{ action: string; kind: string; staff: string }>(
    `select action, kind, staff_id as staff from audit_log where action like 'terms_%' order by id desc limit 2`,
  );
  expect(lines).toEqual([
    { action: 'terms_taken_back', kind: 'money', staff: world.owner.id },
    { action: 'terms_announced', kind: 'money', staff: world.owner.id },
  ]);
});

test('AC-11 nobody but the owner changes terms, shares or the free period', async () => {
  const before = await page();
  const { seen } = before;
  const asked = [
    ['', { ...TERMS, rate: 100, seen }],
    ['/take-back', { seen }],
    ['/free-until', { day: '2099-01-01', seen }],
  ] as const;
  for (const role of ['support', 'phoneAgent', 'captainReviewer', 'accountant'] as Role[]) {
    const person = await openAccount(world.nawaina, role);
    for (const [path, body] of asked) {
      expect((await panel(person, 'POST', path, body)).status, `${role} ${path}`).toBe(403);
    }
    const share = await send(world.nawaina, 'POST', 'admin/agent-settings', {
      ...{ cookie: person.cookie, body: { share: 0 } },
    });
    expect(share.status).toBe(403);
  }
  for (const [path, body] of asked) {
    expect((await panel({ cookie: '' }, 'POST', path, body)).status).toBe(401);
    const byPhone = await ask(world.nawaina, 'POST', `admin/commission-terms${path}`, {
      ...{ token: captain.token, body },
    });
    expect(byPhone.status).toBe(401);
  }
  expect(await page()).toEqual({ ...before, now: expect.any(String) });
});
