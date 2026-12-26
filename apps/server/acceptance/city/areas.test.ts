// S-010, AC-14, AC-16 and AC-17 at the server: the border of the city and the service area.
import {
  approveArea,
  approveTariff,
  BORDER,
  emptyCity,
  type Point,
  periods,
  RATES,
  SERVICE_AREA,
} from '@nawaina/test-environment/city';
import { send } from '@nawaina/test-environment/staff';
import { afterAll, beforeAll, beforeEach, expect, test } from 'vitest';
import { startWorld, type World } from './world.ts';

let world: World;
beforeAll(async () => {
  world = await startWorld();
});
afterAll(() => world?.close());
beforeEach(() => emptyCity(world.nawaina));

type Area = { id: string; points: Point[]; startsAt: string };
const at = (longitude: number, latitude: number): Point => ({ longitude, latitude });
const approve = (
  ...args: Parameters<typeof approveArea> extends [unknown, unknown, ...infer R] ? R : never
) => approveArea(world.nawaina, world.owner, ...args);
const approved = async (...args: Parameters<typeof approve>) => {
  const answer = await approve(...args);
  const body = await answer.json();
  expect(answer.status, JSON.stringify(body)).toBe(201);
  return body as { area: Area; changedMeanwhile: boolean };
};
const preview = async (kind: string, points: Point[]) => {
  const answer = await send(world.nawaina, 'POST', 'admin/areas/preview', {
    cookie: world.owner.cookie,
    body: { kind, points },
  });
  const body = await answer.json();
  expect(answer.status, JSON.stringify(body)).toBe(200);
  return body as {
    problem: { kind: string; at: Point } | null;
    example: { from: string; to: string; old: number | null; new: number } | null;
    rises: boolean;
  };
};
const overview = async () => {
  const answer = await send(world.nawaina, 'GET', 'admin/areas', { cookie: world.owner.cookie });
  expect(answer.status).toBe(200);
  return (await answer.json()) as {
    cityBorder: { inForce: Area | null; waiting: Area[]; latest: string | null };
    serviceArea: { inForce: Area | null; waiting: Area[]; latest: string | null };
    history: { kind: string; madeBy: { name: string } }[];
  };
};

/** Its two diagonals cross in the middle: 37.045, 36.5875. */
const CROSSED = [at(37.02, 36.57), at(37.07, 36.605), at(37.07, 36.57), at(37.02, 36.605)];
/** One corner lies outside the service area, in the north. */
const LEAVES = [at(37.02, 36.57), at(37.07, 36.57), at(37.07, 36.605), at(37.045, 36.66), at(37.02, 36.605)];

test('AC-17 a line that crosses itself is not saved, and the answer says where', async () => {
  await approved('serviceArea', SERVICE_AREA);
  const answer = await approve('cityBorder', CROSSED);
  expect(answer.status).toBe(400);
  expect(await answer.json()).toMatchObject({ code: 'validation_failed', reason: 'crosses' });
  const { problem } = await preview('cityBorder', CROSSED);
  expect(problem?.kind).toBe('crosses');
  expect(problem?.at.longitude).toBeCloseTo(37.045, 3);
  expect(problem?.at.latitude).toBeCloseTo(36.5875, 3);
  expect((await overview()).cityBorder.inForce).toBeNull();
});

test('AC-17 a border that leaves the service area is not saved, from either side', async () => {
  // Without a service area every border leaves it.
  expect(await (await approve('cityBorder', BORDER)).json()).toMatchObject({ reason: 'leaves' });
  const { area } = await approved('serviceArea', SERVICE_AREA);
  expect(await (await approve('cityBorder', LEAVES)).json()).toMatchObject({
    code: 'validation_failed',
    reason: 'leaves',
  });
  const { problem } = await preview('cityBorder', LEAVES);
  expect(problem?.kind).toBe('leaves');
  expect(problem?.at.latitude).toBeGreaterThan(36.63);
  expect(problem?.at.latitude).toBeLessThan(36.66);

  await approved('cityBorder', BORDER);
  // The service area shrinks until the border does not fit any more.
  const small = [at(37.03, 36.5), at(37.18, 36.5), at(37.18, 36.63), at(37.03, 36.63)];
  expect(await (await approve('serviceArea', small, 'now', area.id)).json()).toMatchObject({
    reason: 'leaves',
  });
  expect((await preview('serviceArea', small)).problem?.kind).toBe('leaves');
  expect((await overview()).serviceArea.inForce?.id).toBe(area.id);
});

test('AC-17 the database itself refuses both', async () => {
  await approved('serviceArea', SERVICE_AREA);
  const write = (points: Point[]) => {
    const ring = [...points, points[0] as Point].map(({ longitude, latitude }) => `${longitude} ${latitude}`);
    return world.db
      .insertInto('city_areas')
      .values({ kind: 'cityBorder', area: `POLYGON((${ring.join(',')}))`, made_by: world.owner.id })
      .execute();
  };
  await expect(write(CROSSED)).rejects.toThrow();
  await expect(write(LEAVES)).rejects.toThrow();
  await write(BORDER);
  await expect(world.nawaina.query('update city_areas set kind = kind')).rejects.toThrow();
  await expect(world.nawaina.query('delete from city_areas')).rejects.toThrow();
});

test('AC-15 a known ride has an old and a new price, and a border that makes it dearer waits', async () => {
  await approved('serviceArea', SERVICE_AREA);
  const { area } = await approved('cityBorder', BORDER);
  await approveTariff(world.nawaina, world.owner, periods({ ...RATES, kmOutside: 200_00 }));
  const wider = BORDER.map(({ longitude, latitude }) =>
    at(longitude < 37.04 ? longitude - 0.01 : longitude, latitude),
  );
  expect(await preview('cityBorder', wider)).toMatchObject({ problem: null, rises: false });
  // Only the west of the town stays inside, so the example has metres outside.
  const smaller = [at(37.02, 36.57), at(37.041, 36.57), at(37.041, 36.605), at(37.02, 36.605)];
  const seen = await preview('cityBorder', smaller);
  expect(seen.rises).toBe(true);
  expect(seen.example?.old).toBeGreaterThan(0);
  expect(seen.example?.new).toBeGreaterThan(seen.example?.old ?? 0);
  // INV-8: what makes a price rise is announced first.
  expect(await (await approve('cityBorder', smaller, 'now', area.id)).json()).toMatchObject({
    code: 'validation_failed',
    reason: 'rises_now',
  });
  await approved('cityBorder', smaller, 'midnight', area.id);
  const { cityBorder } = await overview();
  expect(cityBorder.inForce?.id).toBe(area.id);
  expect(cityBorder.waiting).toHaveLength(1);
});

test('AC-16 two borders at the same moment: both are kept, and the second is told', async () => {
  const both = await Promise.all([
    approved('serviceArea', SERVICE_AREA),
    approved('serviceArea', SERVICE_AREA),
  ]);
  expect(both.map(({ changedMeanwhile }) => changedMeanwhile).sort()).toEqual([false, true]);
  const { history, serviceArea } = await overview();
  expect(history).toHaveLength(2);
  expect(history[0]).toMatchObject({ kind: 'serviceArea', madeBy: { name: world.owner.name } });
  expect(serviceArea.inForce?.id).toBe(both.find(({ changedMeanwhile }) => changedMeanwhile)?.area.id);
  expect(serviceArea.inForce?.points).toEqual(SERVICE_AREA);
});
