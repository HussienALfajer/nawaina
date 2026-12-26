// S-010, AC-13 to AC-16 and AC-19 at the server: which tariffs can be approved, by whom, and that
// nobody can change one. Sentences 3, 4, 10 and 11 of what the owner approved.
import {
  approveArea,
  approveTariff,
  emptyCity,
  type Period,
  periods,
  RATES,
  type Rates,
  SERVICE_AREA,
} from '@nawaina/test-environment/city';
import { openAccount, send } from '@nawaina/test-environment/staff';
import { afterAll, beforeAll, beforeEach, expect, test } from 'vitest';
import { startWorld, type World } from './world.ts';

let world: World;
beforeAll(async () => {
  world = await startWorld();
});
afterAll(() => world?.close());
beforeEach(() => emptyCity(world.nawaina));

type Tariff = { id: string; number: number; startsAt: string; periods: Period[] };
type Overview = {
  inForce: Tariff | null;
  waiting: Tariff[];
  latest: string | null;
  history: {
    id: string;
    number: number;
    startsAt: string;
    savedAt: string;
    madeBy: { id: string; name: string };
  }[];
};
const overview = async () => {
  const answer = await send(world.nawaina, 'GET', 'admin/tariffs', { cookie: world.owner.cookie });
  expect(answer.status).toBe(200);
  return (await answer.json()) as Overview;
};
const approved = async (
  ...args: Parameters<typeof approveTariff> extends [unknown, unknown, ...infer R] ? R : never
) => {
  const answer = await approveTariff(world.nawaina, world.owner, ...args);
  const body = await answer.json();
  expect(answer.status, JSON.stringify(body)).toBe(201);
  return body as { tariff: Tariff; changedMeanwhile: boolean };
};
const preview = async (all: Period[]) => {
  const answer = await send(world.nawaina, 'POST', 'admin/tariffs/preview', {
    cookie: world.owner.cookie,
    body: { periods: all },
  });
  const body = await answer.json();
  expect(answer.status, JSON.stringify(body)).toBe(200);
  return body as {
    rides: { period: number; vehicleType: string; ride: string; old: number | null; new: number }[];
    largeChanges: { period: number; vehicleType: string; amount: keyof Rates; old: number; new: number }[];
    cheaperOutside: { period: number; vehicleType: string }[];
    rises: boolean;
  };
};
const [day, night] = periods() as [Period, Period];

const WRONG: [string, string, Period[]][] = [
  ['an hour without a price', 'gap', [day, { ...night, toMinute: 5 * 60 }]],
  ['no period at all', 'gap', []],
  ['an hour with two prices', 'overlap', [day, { ...night, toMinute: 7 * 60 }]],
  [
    'two prices on one date',
    'overlap',
    [
      day,
      night,
      { ...day, name: 'أ', date: '2027-03-20', fromMinute: 600, toMinute: 900 },
      { ...day, name: 'ب', date: '2027-03-20', fromMinute: 899, toMinute: 1000 },
    ],
  ],
  ['a negative amount', 'amount', periods({ ...RATES, kmInside: -1 })],
  ['a minimum that is not a multiple of 10 SYP', 'minimum', periods({ ...RATES, minimum: 105_00 })],
];

test.each(WRONG)('AC-13 %s cannot be sent past the page', async (_, reason, all) => {
  const answer = await approveTariff(world.nawaina, world.owner, all);
  expect(answer.status).toBe(400);
  expect(await answer.json()).toMatchObject({ code: 'validation_failed', reason });
  expect((await overview()).history).toEqual([]);
});

/** Past all of our code, with the rights of the server. */
const write = (all: Period[]) =>
  world.db.transaction().execute(async (trx) => {
    const { id } = await trx
      .insertInto('tariffs')
      .values({ made_by: world.owner.id })
      .returning('id')
      .executeTakeFirstOrThrow();
    for (const [position, { name, date, fromMinute, toMinute, rates }] of all.entries()) {
      const period = await trx
        .insertInto('tariff_periods')
        .values({
          tariff_id: id,
          position,
          name,
          on_date: date,
          from_minute: fromMinute,
          to_minute: toMinute,
        })
        .returning('id')
        .executeTakeFirstOrThrow();
      for (const [vehicle_type, one] of Object.entries(rates)) {
        await trx
          .insertInto('tariff_rates')
          .values({
            period_id: period.id,
            vehicle_type,
            opening: one.opening,
            km_inside: one.kmInside,
            km_outside: one.kmOutside,
            minute: one.minute,
            minimum: one.minimum,
          })
          .execute();
      }
    }
  });

test.each(WRONG)('AC-13 the database itself refuses %s', async (_, __, all) => {
  await expect(write(all)).rejects.toThrow();
  expect((await overview()).history).toEqual([]);
});

test('AC-13 the database refuses a period without a price for every vehicle type', async () => {
  await write(periods());
  const { private: _, ...taxiOnly } = day.rates;
  await expect(write([{ ...day, rates: taxiOnly as Period['rates'] }, night])).rejects.toThrow();
});

test('AC-14 an amount that rises cannot start now; one that only falls can', async () => {
  const { tariff } = await approved();
  for (const name of Object.keys(RATES) as (keyof Rates)[]) {
    const step = name === 'minimum' ? 10_00 : 1;
    // One amount, of one vehicle type, at night, while everything else falls.
    const cheap = { ...RATES, opening: 40_00 };
    const all = periods(cheap, { ...cheap, [name]: RATES[name] + step }, cheap);
    const answer = await approveTariff(world.nawaina, world.owner, all, 'now', tariff.id);
    expect(answer.status, name).toBe(400);
    expect(await answer.json()).toMatchObject({ code: 'validation_failed', reason: 'rises_now' });
    expect((await preview(all)).rises, name).toBe(true);
  }
  // A dearer hour rises too, although no amount is new.
  const nights = periods(RATES, { ...RATES, minute: 2_00 });
  const { tariff: second } = await approved(nights, 'now', tariff.id);
  const [d, n] = nights as [Period, Period];
  const longer = [
    { ...d, toMinute: 23 * 60 },
    { ...n, fromMinute: 23 * 60 },
  ];
  expect((await approveTariff(world.nawaina, world.owner, longer, 'now', second.id)).status).toBe(400);
  expect((await approveTariff(world.nawaina, world.owner, longer, 'midnight', second.id)).status).toBe(201);
});

test('AC-15 the three rides have an old and a new price, large changes are named', async () => {
  const first = await preview(periods());
  // By hand: 50 + 3×30 + 8×3 = 164; 50 + 3×30 + 9×45 + 18×3 = 599; 50 + 30 + 9 = 89, at least 100.
  expect(first.rides.filter(({ period, vehicleType }) => period === 0 && vehicleType === 'taxi')).toEqual([
    { period: 0, vehicleType: 'taxi', ride: 'inside', old: null, new: 160_00 },
    { period: 0, vehicleType: 'taxi', ride: 'village', old: null, new: 600_00 },
    { period: 0, vehicleType: 'taxi', ride: 'short', old: null, new: 100_00 },
  ]);
  await approved();
  // 30% is not above 30%; one unit more is.
  const at30 = await preview(periods({ ...RATES, kmInside: 39_00 }));
  expect(at30.largeChanges).toEqual([]);
  const more = await preview(periods({ ...RATES, kmInside: 39_01, opening: 34_99 }, RATES, RATES));
  expect(more.largeChanges).toEqual([
    { period: 0, vehicleType: 'taxi', amount: 'opening', old: 50_00, new: 34_99 },
    { period: 0, vehicleType: 'taxi', amount: 'kmInside', old: 30_00, new: 39_01 },
  ]);
  // 34.99 + 117.03 + 24 = 176.02
  expect(more.rides[0]).toEqual({ period: 0, vehicleType: 'taxi', ride: 'inside', old: 160_00, new: 180_00 });
  expect(more.cheaperOutside).toEqual([]);
  const wrongWay = await preview(periods({ ...RATES, kmOutside: 29_99 }, RATES, RATES));
  expect(wrongWay.cheaperOutside).toEqual([{ period: 0, vehicleType: 'taxi' }]);
  // Looking changes nothing.
  expect((await overview()).history).toHaveLength(1);
});

test('AC-15 the history names who and when, the log as well, and nobody can edit either', async () => {
  const { tariff } = await approved();
  const { history, inForce, latest } = await overview();
  expect(history).toMatchObject([
    { id: tariff.id, startsAt: tariff.startsAt, madeBy: { id: world.owner.id, name: world.owner.name } },
  ]);
  expect(Math.abs(Date.now() - Date.parse(history[0]?.savedAt ?? ''))).toBeLessThan(60_000);
  expect(inForce).toMatchObject({ id: tariff.id, periods: periods() });
  expect(latest).toBe(tariff.id);
  const log = await send(world.nawaina, 'GET', 'admin/log?kind=city', { cookie: world.owner.cookie });
  expect(((await log.json()) as { lines: object[] }).lines[0]).toMatchObject({
    action: 'tariff_approved',
    who: { id: world.owner.id },
    startsAt: tariff.startsAt,
  });

  for (const [table, column] of [
    ['tariffs', 'starts_at'],
    ['tariff_periods', 'name'],
    ['tariff_rates', 'minute'],
  ] as const) {
    for (const statement of [`update ${table} set ${column} = ${column}`, `delete from ${table}`]) {
      // The server may not, and the owner of the tables is stopped as well.
      await expect(
        world.db.executeQuery({ sql: statement, parameters: [] } as never),
        statement,
      ).rejects.toThrow();
      await expect(world.nawaina.query(statement), statement).rejects.toThrow();
    }
  }
  // Nor can anybody add a price to it afterwards.
  await expect(
    world.nawaina.query(
      `insert into tariff_periods (tariff_id, position, name, on_date, from_minute, to_minute)
       values ($1, 9, 'لاحقًا', '2027-01-01', 0, 60)`,
      [tariff.id],
    ),
  ).rejects.toThrow();
  expect((await overview()).inForce).toEqual(inForce);
});

test('AC-16 of two approvals at the same moment both are kept, the later counts, and one is told', async () => {
  const { tariff: first } = await approved();
  const other = await openAccount(world.nawaina, 'owner', 'هدى المجرّبة');
  const cheaper = [40_00, 45_00].map((opening) => periods({ ...RATES, opening }));
  const answers = await Promise.all(
    [world.owner, other].map((who, index) =>
      approveTariff(world.nawaina, who, cheaper[index], 'midnight', first.id),
    ),
  );
  expect(answers.map(({ status }) => status)).toEqual([201, 201]);
  const both = (await Promise.all(answers.map((answer) => answer.json()))) as {
    tariff: Tariff;
    changedMeanwhile: boolean;
  }[];
  both.sort((a, b) => a.tariff.number - b.tariff.number);
  expect(both.map(({ changedMeanwhile }) => changedMeanwhile)).toEqual([false, true]);
  const { history, waiting, latest } = await overview();
  expect(history.map(({ id }) => id)).toEqual([both[1]?.tariff.id, both[0]?.tariff.id, first.id]);
  expect(latest).toBe(both[1]?.tariff.id);
  // Both start at the same midnight, so only the later one ever counts.
  expect(waiting.map(({ id }) => id)).toEqual([both[1]?.tariff.id]);
});

test('AC-16 the same approval sent again is one version, and another one with its key is refused', async () => {
  const key = crypto.randomUUID();
  const body = { periods: periods(), start: 'now', basedOn: null };
  const again = await Promise.all(
    [1, 2, 3, 4].map(() =>
      send(world.nawaina, 'POST', 'admin/tariffs', { cookie: world.owner.cookie, body, key }),
    ),
  );
  const ids = await Promise.all(
    again.map(async (answer) => ((await answer.json()) as { tariff: Tariff }).tariff.id),
  );
  expect(new Set(ids).size).toBe(1);
  expect((await overview()).history).toHaveLength(1);
  const reused = await send(world.nawaina, 'POST', 'admin/tariffs', {
    cookie: world.owner.cookie,
    body: { ...body, start: 'midnight' },
    key,
  });
  expect(reused.status).toBe(409);
  expect(await reused.json()).toMatchObject({ code: 'idempotency_key_reused' });
});

test('AC-19 a support agent who sends the request directly is refused, and nothing changes', async () => {
  const support = await openAccount(world.nawaina, 'support', 'ريم المجرّبة');
  const { cookie } = support;
  for (const answer of [
    await approveTariff(world.nawaina, support),
    await approveArea(world.nawaina, support, 'serviceArea', SERVICE_AREA),
    await send(world.nawaina, 'GET', 'admin/tariffs', { cookie }),
    await send(world.nawaina, 'GET', 'admin/areas', { cookie }),
    await send(world.nawaina, 'GET', 'admin/settings', { cookie }),
    await send(world.nawaina, 'POST', 'admin/settings', { cookie, body: { numbers: { offerSeconds: 20 } } }),
    await send(world.nawaina, 'POST', 'admin/tariffs/preview', { cookie, body: { periods: periods() } }),
  ]) {
    expect(answer.status, answer.url).toBe(403);
    expect(await answer.json()).toMatchObject({ code: 'not_allowed' });
  }
  expect((await approveTariff(world.nawaina, { ...support, cookie: '' })).status).toBe(401);
  expect((await overview()).history).toEqual([]);
  const [row] = await world.nawaina.query('select count(*)::int as count from city_areas');
  expect(row).toEqual({ count: 0 });
});
