// S-010, AC-19 at the server: the settings of the page.
import { nextInSyria } from '@nawaina/test-environment/city';
import { send } from '@nawaina/test-environment/staff';
import { afterAll, beforeAll, expect, test } from 'vitest';
import { startWorld, type World } from './world.ts';

let world: World;
beforeAll(async () => {
  world = await startWorld();
});
afterAll(() => world?.close());

type Settings = {
  numbers: Record<string, { value: number; least: number; most: number }>;
  supportPhone: string | null;
  announcement: { text: string; until: string } | null;
  ordersPaused: { reason: string } | null;
};
const read = async () => {
  const answer = await send(world.nawaina, 'GET', 'admin/settings', { cookie: world.owner.cookie });
  expect(answer.status).toBe(200);
  return (await answer.json()) as Settings;
};
const change = (body: object) =>
  send(world.nawaina, 'POST', 'admin/settings', { cookie: world.owner.cookie, body });

/** From the table under Settings in the spec, those that the page has a field for. */
const START = {
  captainsPerRound: 3,
  offerSeconds: 15,
  searchSeconds: 90,
  pickupMaxMetres: 3000,
  aleppoPickupMaxMetres: 6000,
  aleppoOfferSeconds: 30,
  aleppoSearchSeconds: 180,
  aleppoStopRestPercent: 50,
  noShowMinutes: 5,
  startCodeTries: 5,
  signInCodeMinutes: 5,
  signInCodeTries: 5,
  messagesPerNumberPerDay: 5,
  freeCancelMinutes: 2,
  captainLateMinutes: 5,
  waitingMinutePrice: 500,
  waitingMostMinutes: 15,
  penaltiesBeforeTalk: 3,
};

test('AC-19 the settings start with the values of the spec', async () => {
  const { numbers, ...rest } = await read();
  expect(Object.fromEntries(Object.entries(numbers).map(([name, { value }]) => [name, value]))).toEqual(
    START,
  );
  expect(rest).toEqual({ supportPhone: null, policePhone: null, announcement: null, ordersPaused: null });
  const names = ['priceWarningPercent', 'roadWithinMetres'];
  const hidden = await world.nawaina.query(
    'select setting_at(name) as value from unnest($1::text[]) as name',
    [names],
  );
  expect(hidden.map(({ value }) => value)).toEqual([30, 200]);
});

test('AC-19 a value outside its range is refused by the server and by the database, and nothing else is saved', async () => {
  const before = await read();
  for (const [name, { least, most }] of Object.entries(before.numbers)) {
    for (const value of [least - 1, most + 1, least + 0.5]) {
      const other = name === 'offerSeconds' ? 'noShowMinutes' : 'offerSeconds';
      const answer = await change({ numbers: { [other]: 20, [name]: value } });
      expect(answer.status, `${name} ${value}`).toBe(400);
      expect(await answer.json()).toMatchObject({ code: 'validation_failed' });
      await expect(
        world.nawaina.query(
          `insert into setting_changes (name, value, made_by, reason) values ($1, $2::text::jsonb, $3, 'x')`,
          [name, String(value), world.owner.id],
        ),
        `${name} ${value}`,
      ).rejects.toThrow();
    }
  }
  expect((await change({ numbers: { noSuchSetting: 1 } })).status).toBe(400);
  expect(await read()).toEqual(before);
});

test('AC-19 what the owner saves counts at once and is in the log with old and new', async () => {
  const answer = await change({ numbers: { offerSeconds: 20, captainsPerRound: 4 } });
  expect(answer.status).toBe(200);
  const { numbers } = await read();
  expect([numbers.offerSeconds?.value, numbers.captainsPerRound?.value]).toEqual([20, 4]);
  const log = await send(world.nawaina, 'GET', 'admin/log?kind=settings', { cookie: world.owner.cookie });
  const { lines } = (await log.json()) as { lines: Record<string, unknown>[] };
  expect(lines).toHaveLength(2);
  expect(lines).toEqual(
    expect.arrayContaining([
      expect.objectContaining({ action: 'setting_changed', setting: 'offerSeconds', old: 15, new: 20 }),
      expect.objectContaining({ action: 'setting_changed', setting: 'captainsPerRound', old: 3, new: 4 }),
    ]),
  );
});

test('AC-19 the number for calls, the message until midnight and the stop of all orders', async () => {
  expect((await change({ supportPhone: '+963 900 000 000' })).status).toBe(200);
  expect((await read()).supportPhone).toBe('+963900000000');
  expect((await change({ supportPhone: 'اتصل بي' })).status).toBe(400);
  expect((await change({ supportPhone: null })).status).toBe(200);

  expect((await change({ announcement: 'طريق السوق مغلق اليوم حتى 17:00' })).status).toBe(200);
  expect((await read()).announcement).toEqual({
    text: 'طريق السوق مغلق اليوم حتى 17:00',
    until: nextInSyria(0).toISOString(),
  });
  expect((await change({ announcement: 'أ'.repeat(91) })).status).toBe(400);
  expect((await change({ announcement: null })).status).toBe(200);

  expect((await change({ ordersPaused: 'just_because' })).status).toBe(400);
  expect((await change({ ordersPaused: 'storm' })).status).toBe(200);
  expect((await read()).ordersPaused).toEqual({ reason: 'storm' });
  expect((await change({ ordersPaused: null })).status).toBe(200);
  expect(await read()).toMatchObject({
    supportPhone: null,
    policePhone: null,
    announcement: null,
    ordersPaused: null,
  });
});
