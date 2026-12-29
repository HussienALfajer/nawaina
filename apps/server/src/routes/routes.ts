import { Logger } from '@nestjs/common';
import type { Kysely } from 'kysely';
import type { DB } from '../database/schema.generated.ts';
import { ProblemError } from '../http/problem.ts';
import { settingAt } from '../settings/settings.ts';

export type Point = { longitude: number; latitude: number };
/** Where something happens on the way, in the words of OSRM. The first one is the start, the last one the end. */
export type Turn = {
  at: Point;
  type: string;
  modifier: string | null;
  /** Of a roundabout: which exit. */
  exit: number | null;
  street: string | null;
  /** From here to the next one. */
  metres: number;
  seconds: number;
};
export type Route = {
  line: Point[];
  metres: number;
  seconds: number;
  turns: Turn[];
  /** From each point of the line to the next one. Nothing when the server did not say it for every one. */
  secondsBetween: number[] | null;
};
/** Where the prices and ways of a city come from. */
export type City = { db: Kysely<DB>; routingUrl: string };

/** What we read of the answer of OSRM: https://project-osrm.org/docs/v6.0.0/api/ */
type Answer = {
  code: string;
  routes?: {
    distance: number;
    duration: number;
    geometry: { coordinates: [number, number][] };
    legs: {
      annotation?: { duration?: number[] };
      steps: {
        distance: number;
        duration: number;
        name?: string;
        maneuver: { location: [number, number]; type: string; modifier?: string; exit?: number };
      }[];
    }[];
  }[];
};

/** A way is there in a few milliseconds. Whoever waits longer waits for a server that is stuck. */
const GIVE_UP_AFTER_MS = 2_000;
const logger = new Logger('Routes');

const pointOf = ([longitude, latitude]: [number, number]): Point => ({ longitude, latitude });
/** AC-8: never a straight line in its place, and no number. */
const noRoute = () => new ProblemError(409, 'no_route', 'There is no way by road between these places');

async function question<Told>(address: string): Promise<Told> {
  try {
    const response = await fetch(address, { signal: AbortSignal.timeout(GIVE_UP_AFTER_MS) });
    return (await response.json()) as Told;
  } catch (error) {
    // Without the places, which nobody may read in a log.
    logger.error(`The routing server does not answer: ${error instanceof Error ? error.name : 'unknown'}`);
    throw noRoute();
  }
}

/** A car that drives is on a street at most this far away, and its phone knows the direction no better than this. */
const DRIVEN_STREET = { metres: 35, degrees: 60 };

/**
 * The way by road from one point to another. Refuses with `no_route` when nobody knows one. A car may stand
 * further from a road than a customer may order. With its `heading` the way goes on in that direction, and does
 * not begin with turning around, where such a street is near.
 */
export async function routeBetween(
  { db, routingUrl }: City,
  from: Point,
  to: Point,
  { isFromCar = false, heading = null }: { isFromCar?: boolean; heading?: number | null } = {},
): Promise<Route> {
  const within = await settingAt(db, 'roadWithinMetres');
  const places = [from, to].map(({ longitude, latitude }) => `${longitude},${latitude}`).join(';');
  const query = 'overview=full&geometries=geojson&steps=true&annotations=duration';
  const askWithin = (start: string) =>
    question<Answer>(`${routingUrl}/route/v1/driving/${places}?${query}&radiuses=${start}`);
  const anywhere = `${isFromCar ? 'unlimited' : within};${within}`;
  let answer: Answer | undefined;
  if (heading !== null) {
    const { metres, degrees } = DRIVEN_STREET;
    answer = await askWithin(`${metres};${within}&bearings=${Math.round(heading) % 360},${degrees};`);
  }
  if (!answer?.routes?.[0]) answer = await askWithin(anywhere);
  const [route] = answer.routes ?? [];
  if (answer.code !== 'Ok' || !route) throw noRoute();
  const between = route.legs.flatMap(({ annotation }) => annotation?.duration ?? []);
  return {
    line: route.geometry.coordinates.map(pointOf),
    secondsBetween: between.length === route.geometry.coordinates.length - 1 ? between : null,
    metres: Math.round(route.distance),
    seconds: Math.round(route.duration),
    turns: route.legs
      .flatMap(({ steps }) => steps)
      .map(({ distance, duration, name, maneuver }) => ({
        at: pointOf(maneuver.location),
        type: maneuver.type,
        modifier: maneuver.modifier ?? null,
        exit: maneuver.exit ?? null,
        street: name || null,
        metres: Math.round(distance),
        seconds: Math.round(duration),
      })),
  };
}

/**
 * How far each of these cars is from one place, by road and in the order given; nothing for one that has no
 * way there. A car may stand beside the road, in a yard: the metres to the road count too, so that no way
 * is shorter than the straight line.
 */
export async function waysTo(
  { db, routingUrl }: City,
  cars: Point[],
  to: Point,
): Promise<({ metres: number; seconds: number } | null)[]> {
  if (cars.length === 0) return [];
  const within = await settingAt(db, 'roadWithinMetres');
  const places = [to, ...cars].map(({ longitude, latitude }) => `${longitude},${latitude}`).join(';');
  const radiuses = [within, ...cars.map(() => 'unlimited')].join(';');
  const query = `destinations=0&annotations=duration,distance&radiuses=${radiuses}`;
  const answer = await question<{
    code: string;
    distances?: (number | null)[][];
    durations?: (number | null)[][];
    sources?: { distance: number }[];
  }>(`${routingUrl}/table/v1/driving/${places}?${query}`);
  if (answer.code !== 'Ok') throw noRoute();
  return cars.map((_, index) => {
    const metres = answer.distances?.[index + 1]?.[0];
    const seconds = answer.durations?.[index + 1]?.[0];
    if (typeof metres !== 'number' || typeof seconds !== 'number') return null;
    const toTheRoad = answer.sources?.[index + 1]?.distance ?? 0;
    return { metres: Math.round(metres + toTheRoad), seconds: Math.round(seconds) };
  });
}

/** Further away it would be the name of another street. */
const AT_A_STREET_METRES = 60;

/** The street at this point. Nothing where the map has no name for it, or nobody answers. */
export async function streetAt(routingUrl: string, { longitude, latitude }: Point): Promise<string | null> {
  const answer = await question<{ code: string; waypoints?: { name?: string; distance: number }[] }>(
    `${routingUrl}/nearest/v1/driving/${longitude},${latitude}?number=1`,
  ).catch(() => undefined);
  const [road] = answer?.waypoints ?? [];
  return (road && road.distance <= AT_A_STREET_METRES && road.name) || null;
}
