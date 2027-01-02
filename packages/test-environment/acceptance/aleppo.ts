// S-029: what the acceptance tests of the server and of the panel share: a table of prices to Aleppo, places with
// doors, and captains who stand there. Amounts are minor units: 900_00 is 900 SYP, and all of them are invented (Q-11).
import type { TestEnvironment } from '../src/index.ts';
import type { Point } from './city.ts';
import { ask } from './phones.ts';
import { at, type Customer, good, HERE, type Json, type VehicleType } from './rides.ts';
import { type Staff, send } from './staff.ts';

type Phone = { token: string };
export type Start = 'now' | 'midnight' | 'sunday';

/** From where every way of the table is measured. Our map has it already. */
export const MIDDLE = at(37.0447, 36.5862);
/** A door in a village of Azaz, far from the middle. */
export const VILLAGE = at(36.985, 36.545);
/** «حدود حلب». */
export const ALEPPO: Point[] = [at(37.02, 36.14), at(37.26, 36.14), at(37.26, 36.29), at(37.02, 36.29)];
/** The points of the table: 44.8, 49.5 and 60.5 km by road from the middle of Azaz. */
export const GARAGE = at(37.119079, 36.237958);
export const UNIVERSITY = at(37.126647, 36.209607);
export const AIRPORT = at(37.226374, 36.185978);
/** Houses. The tests ask the routing server itself whether they still lie where they have to. */
/** 3 km more from Azaz than the garage, which is its nearest point. */
export const HOUSE_FURTHER = at(37.138, 36.235);
/** 1 km before the garage. */
export const HOUSE_BEFORE = at(37.11, 36.239);
/** On the map it is nearer to the garage, by road to the university. */
export const HOUSE_BETWEEN = at(37.146, 36.247);
export const IN_ALEPPO = at(37.13, 36.205);
/** By road from the garage: 0.5, 5.8 and 6.1 km. */
export const AT_GARAGE = at(37.118, 36.236);
export const WITHIN_6_KM = at(37.126, 36.209);
export const BEYOND_6_KM = at(37.134, 36.209);
/** By road from `HERE` in Azaz: 5.7 and 6.1 km. */
export const WITHIN_6_KM_OF_AZAZ = at(37.088, 36.558);
export const BEYOND_6_KM_OF_AZAZ = at(37.088, 36.555);

export const PRICES = {
  garage: { taxi: 900_00, private: 760_00 },
  university: { taxi: 950_00, private: 800_00 },
  airport: { taxi: 1_100_00, private: 930_00 },
};
export const FURTHER_KM = 30_00;
export const PENALTY = 200_00;
/** Of the tariff of the tests. */
export const MINIMUM = 100_00;

export type Landmark = Point & { id: string; name: string };
export type TablePoint = { landmarkId: string; taxi: number; private: number };
export type Draft = { points: TablePoint[]; furtherKm: number; penalty: number };
export type Table = {
  id: string;
  startsAt: string;
  furtherKm: number;
  penalty: number;
  points: (TablePoint & Point & { name: string; metres: number })[];
};

async function body<Value>(answer: Response): Promise<Value> {
  const text = await answer.text();
  if (answer.status >= 300) throw new Error(`${answer.status} ${text}`);
  return JSON.parse(text) as Value;
}

/** As the owner adds it on «أسماء الأماكن». Shown at once. */
export const addPlace = async (
  nawaina: TestEnvironment,
  { cookie }: Staff,
  name: string,
  place: Point,
  type = 'landmark',
): Promise<Landmark> =>
  body(
    await send(nawaina, 'POST', 'admin/landmarks', { cookie, body: { name, nicknames: [], type, ...place } }),
  );

export const drawAleppo = (
  nawaina: TestEnvironment,
  { cookie }: Staff,
  points: Point[] = ALEPPO,
  start: Start = 'now',
  basedOn: string | null = null,
) => send(nawaina, 'POST', 'admin/areas', { cookie, body: { kind: 'aleppo', points, start, basedOn } });

export const announce = (
  nawaina: TestEnvironment,
  { cookie }: Staff,
  draft: Draft,
  start: Start = 'now',
  key?: string,
) =>
  send(nawaina, 'POST', 'admin/prices/aleppo', {
    ...{ cookie, body: { ...draft, start, basedOn: null } },
    ...(key && { key }),
  });
export const announced = async (...args: Parameters<typeof announce>) =>
  (await body<{ table: Table }>(await announce(...args))).table;
export const tablesAt = async (nawaina: TestEnvironment, { cookie }: Staff) =>
  body<{ inForce: Table | null; waiting: Table[]; history: Table[] }>(
    await send(nawaina, 'GET', 'admin/prices/aleppo', { cookie }),
  );
/** «مثال»: what the page says before anything is announced. */
export const exampleOf = async (
  nawaina: TestEnvironment,
  { cookie }: Staff,
  draft: Draft,
  furtherMetres: number,
) =>
  body<{
    rises: boolean;
    places: Point[];
    example: { pointPrice: number; furtherPrice: number; price: number };
  }>(
    await send(nawaina, 'POST', 'admin/prices/aleppo/preview', { cookie, body: { ...draft, furtherMetres } }),
  );

/** «حدود حلب», three places and the first table. */
export async function openAleppo(nawaina: TestEnvironment, owner: Staff) {
  await body(await drawAleppo(nawaina, owner));
  const garage = await addPlace(nawaina, owner, 'كراجات حلب', GARAGE, 'bus_station');
  const university = await addPlace(nawaina, owner, 'جامعة حلب', UNIVERSITY, 'university');
  const airport = await addPlace(nawaina, owner, 'مطار حلب', AIRPORT, 'airport');
  const draft: Draft = {
    points: [
      { landmarkId: garage.id, ...PRICES.garage },
      { landmarkId: university.id, ...PRICES.university },
      { landmarkId: airport.id, ...PRICES.airport },
    ],
    ...{ furtherKm: FURTHER_KM, penalty: PENALTY },
  };
  return { garage, university, airport, draft, table: await announced(nawaina, owner, draft) };
}
export type Aleppo = Awaited<ReturnType<typeof openAleppo>>;

// Doors ----------------------------------------------------------------------------------------------------

export type Door = Point & { id: string; name: string; isHidden: boolean };
export type PlaceWithDoors = Landmark & { doors: Door[] };
/** One without an ID is new. */
export type DoorDraft = Point & { id?: string; name?: string; isHidden?: boolean };
/** The page saves the place and its doors together. */
export const saveDoors = (
  nawaina: TestEnvironment,
  { cookie }: Staff,
  id: string,
  { place, doors }: { place?: Point; doors: DoorDraft[] },
) =>
  send(nawaina, 'PUT', `admin/places/${id}/doors`, {
    cookie,
    body: {
      ...(place && { place: { longitude: place.longitude, latitude: place.latitude } }),
      doors: doors.map(({ isHidden = false, longitude, latitude, id: doorId, name }) => ({
        ...(doorId ? { id: doorId } : { name }),
        ...{ longitude, latitude, isHidden },
      })),
    },
  });
export const savedDoors = async (...args: Parameters<typeof saveDoors>): Promise<PlaceWithDoors> =>
  body(await saveDoors(...args));

// What a phone sends ---------------------------------------------------------------------------------------

/** What somebody chose: a point of the map, or a place of the list with or without a door. */
export type Chosen = Point & { name?: string; landmarkId?: string; doorId?: string };
export const chosen = ({ id, name, longitude, latitude }: Landmark, door?: { id: string }): Chosen => ({
  ...{ name, longitude, latitude, landmarkId: id },
  ...(door && { doorId: door.id }),
});

export type WayQuote = Json & {
  id: string;
  price: number;
  metres: number;
  minutes: number;
  way: 'azaz' | 'to_aleppo' | 'from_aleppo';
  /** What the price is made of. Null inside Azaz. */
  aleppo: { point: string; pointPrice: number; furtherMetres: number; furtherPrice: number } | null;
  from: Point & { name: string | null };
  to: Point & { name: string | null };
  cash: { price: number; due: number };
  terms: { penalty: number; stopRestPercent?: number | null };
};
export const quoteOf = (
  nawaina: TestEnvironment,
  { token }: Phone,
  { from = HERE, to, vehicleType = 'taxi' }: { from?: Chosen; to: Chosen; vehicleType?: VehicleType },
) => ask(nawaina, 'POST', 'quotes', { token, body: { from, to, vehicleType } });
export const priceOf = async (...args: Parameters<typeof quoteOf>) =>
  good(await quoteOf(...args)) as WayQuote;

/** «نسأل: هل يوجد كابتن قربك في حلب؟» */
export const isNear = (nawaina: TestEnvironment, { token }: Phone, quoteId: string) =>
  ask(nawaina, 'POST', `quotes/${quoteId}/captain-near`, { token, body: {} });

/** What the customer app reads when it opens. */
export const homeOf = async (nawaina: TestEnvironment) =>
  good(await ask(nawaina, 'GET', 'home')) as Json & {
    pricesRiseAt: string | null;
    aleppo: {
      area: Point[];
      points: (Point & {
        landmarkId: string;
        name: string;
        metres: number;
        taxi: number;
        private: number;
      })[];
    } | null;
  };

export type { Customer };
