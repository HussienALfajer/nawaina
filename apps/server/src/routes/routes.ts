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
export type Route = { line: Point[]; metres: number; seconds: number; turns: Turn[] };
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

/** The way by road from one point to another. Refuses with `no_route` when nobody knows one. */
export async function routeBetween({ db, routingUrl }: City, from: Point, to: Point): Promise<Route> {
  const within = await settingAt(db, 'roadWithinMetres');
  const places = [from, to].map(({ longitude, latitude }) => `${longitude},${latitude}`).join(';');
  const query = `overview=full&geometries=geojson&steps=true&radiuses=${within};${within}`;
  let answer: Answer;
  try {
    const response = await fetch(`${routingUrl}/route/v1/driving/${places}?${query}`, {
      signal: AbortSignal.timeout(GIVE_UP_AFTER_MS),
    });
    answer = (await response.json()) as Answer;
  } catch (error) {
    // Without the places, which nobody may read in a log.
    logger.error(`The routing server does not answer: ${error instanceof Error ? error.name : 'unknown'}`);
    throw noRoute();
  }
  const [route] = answer.routes ?? [];
  if (answer.code !== 'Ok' || !route) throw noRoute();
  return {
    line: route.geometry.coordinates.map(pointOf),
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
