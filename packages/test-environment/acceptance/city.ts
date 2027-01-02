// S-010: what the acceptance tests of the server and of the admin panel share: the tariff of the
// approved example, the borders of the tests, and an Azaz that begins empty.
import { execFile } from 'node:child_process';
import { mkdtemp, readFile, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { promisify } from 'node:util';
import type { TestEnvironment } from '../src/index.ts';
import { type Staff, send } from './staff.ts';

export type Point = { longitude: number; latitude: number };
export type Rates = { opening: number; kmInside: number; kmOutside: number; minute: number; minimum: number };
export type Period = {
  name: string;
  /** `2026-12-31` for one day only, null for every day. */
  date: string | null;
  fromMinute: number;
  toMinute: number;
  rates: { taxi: Rates; private: Rates };
};
export type Place = Point & { osmId: string; name: string; type: string };

/** In minor units: opening 50, km 30, outside 45, minute 3, minimum 100 (sentence 9 of the spec). */
export const RATES: Rates = {
  opening: 50_00,
  kmInside: 30_00,
  kmOutside: 45_00,
  minute: 3_00,
  minimum: 100_00,
};
const hour = 60;
/** Day from 06:00 to 22:00, night from 22:00 to 06:00. */
export const periods = (taxi = RATES, night = taxi, own = taxi): Period[] => [
  { name: 'نهار', date: null, fromMinute: 6 * hour, toMinute: 22 * hour, rates: { taxi, private: own } },
  {
    name: 'ليل',
    date: null,
    fromMinute: 22 * hour,
    toMinute: 6 * hour,
    rates: { taxi: night, private: own },
  },
];

const points = (all: [number, number][]): Point[] =>
  all.map(([longitude, latitude]) => ({ longitude, latitude }));
/** Around the streets of Azaz. */
export const BORDER = points([
  [37.02, 36.57],
  [37.07, 36.57],
  [37.07, 36.605],
  [37.02, 36.605],
]);
/** Azaz and most of its villages. */
export const SERVICE_AREA = points([
  [36.92, 36.5],
  [37.18, 36.5],
  [37.18, 36.63],
  [36.92, 36.63],
]);

/** As the panel sends it. */
export const approveTariff = (
  nawaina: TestEnvironment,
  { cookie }: Staff,
  all: Period[] = periods(),
  start: 'now' | 'midnight' | 'sunday' = 'now',
  basedOn: string | null = null,
) => send(nawaina, 'POST', 'admin/tariffs', { cookie, body: { periods: all, start, basedOn } });

export const approveArea = (
  nawaina: TestEnvironment,
  { cookie }: Staff,
  kind: 'serviceArea' | 'cityBorder' | 'aleppo',
  line: Point[],
  start: 'now' | 'midnight' | 'sunday' = 'now',
  basedOn: string | null = null,
) => send(nawaina, 'POST', 'admin/areas', { cookie, body: { kind, points: line, start, basedOn } });

/** As a new copy has it: no tariff, no border, no place. The owner of the database may do that. */
export async function emptyCity(nawaina: TestEnvironment): Promise<void> {
  for (let attempt = 1; ; attempt += 1) {
    try {
      await nawaina.query(`set session_replication_role = replica;
        truncate tariffs, tariff_periods, tariff_rates, city_areas, landmarks, aleppo_tables cascade`);
      return;
    } catch (error) {
      // The last page of the test before may still be reading, and PostgreSQL then ends one of the two.
      if ((error as { code?: string }).code !== '40P01' || attempt === 5) throw error;
    }
  }
}

/** What of the list that `pnpm map:update` made from the small extract lies in this city. */
const placesOf = async (nawaina: TestEnvironment, wanted: string): Promise<Place[]> =>
  (
    JSON.parse(await readFile(join(nawaina.routing?.mapFolder ?? '', 'places.json'), 'utf8')) as (Place & {
      city: string;
    })[]
  ).filter(({ city }) => city === wanted);
export const placesOfAzaz = (nawaina: TestEnvironment) => placesOf(nawaina, 'azaz');
export const placesOfAleppo = (nawaina: TestEnvironment) => placesOf(nawaina, 'aleppo');

/** What `pnpm start` does with a list of places, here with any list. */
export async function importPlaces(nawaina: TestEnvironment, places: Place[]): Promise<string> {
  const folder = await mkdtemp(join(tmpdir(), 'nawaina-places-'));
  await writeFile(join(folder, 'places.json'), JSON.stringify(places));
  const build = process.env.BUILD_FOLDER ? `${process.env.BUILD_FOLDER}/server` : 'dist';
  const { stdout } = await promisify(execFile)(process.execPath, [`${build}/places-import.js`], {
    cwd: resolve(import.meta.dirname, '../../../apps/server'),
    env: { ...process.env, ...nawaina.commandEnvironment, MAP_FOLDER: folder },
  });
  return stdout;
}

/** The next moment at which it is this hour in Syria, which has been three hours ahead of UTC since 2022. */
export function nextInSyria(hours: number, weekday?: number): Date {
  const now = Date.now();
  const inSyria = new Date(now + 3 * 3_600_000);
  for (let day = 0; ; day += 1) {
    const moment = new Date(
      Date.UTC(inSyria.getUTCFullYear(), inSyria.getUTCMonth(), inSyria.getUTCDate() + day, hours - 3),
    );
    const isDay = weekday === undefined || new Date(moment.getTime() + 3 * 3_600_000).getUTCDay() === weekday;
    if (moment.getTime() > now && isDay) return moment;
  }
}
