// The prices to Aleppo as they are being typed. What a door costs is worked out by the server alone.
import type { AleppoPointDraft, AleppoTable } from '@nawaina/api-client';
import type { Point } from '@nawaina/web/map';
import { minorOf, typedOf, VEHICLES, type Vehicle } from './prices-draft.ts';

export type DraftPoint = Point & {
  landmarkId: string;
  name: string;
  /** By road from the middle of Azaz. Known once the table is announced. */
  metres?: number;
} & Record<Vehicle, string>;
export type AleppoDraft = { points: DraftPoint[]; furtherKm: string; penalty: string };
export type WholeAleppo = { points: AleppoPointDraft[]; furtherKm: number; penalty: number };

/** Before the first table: nothing is invented. */
const EMPTY: AleppoDraft = { points: [], furtherKm: '', penalty: '' };

export const aleppoDraftOf = (table: AleppoTable | undefined): AleppoDraft =>
  table
    ? {
        points: table.points.map(({ taxi, private: own, ...point }) => ({
          ...point,
          ...{ taxi: typedOf(taxi), private: typedOf(own) },
        })),
        ...{ furtherKm: typedOf(table.furtherKm), penalty: typedOf(table.penalty) },
      }
    : EMPTY;

/** People pay in cash, whose smallest note is 10 pounds (MON-3). The server refuses anything else too. */
export const isCash = (typed: string): boolean => Number(typed) > 0 && Number(typed) % 10 === 0;

/** Something stands there that cannot be a price. Where a field is empty, something is only missing. */
export const hasWrong = ({ points, furtherKm, penalty }: AleppoDraft): boolean =>
  (furtherKm !== '' && minorOf(furtherKm) === undefined) ||
  [penalty, ...points.flatMap((point) => VEHICLES.map((one) => point[one]))].some(
    (typed) => typed !== '' && !isCash(typed),
  );

/** What the server gets, or nothing while something is missing or wrong. */
export function wholeOf({ points, furtherKm, penalty }: AleppoDraft): WholeAleppo | undefined {
  const further = minorOf(furtherKm);
  const isWhole = points.length > 0 && points.every((point) => VEHICLES.every((one) => isCash(point[one])));
  // Nothing for a kilometre further is a price too: then every house costs what its point costs.
  if (!isWhole || further === undefined || !isCash(penalty)) return undefined;
  return {
    points: points.map(({ landmarkId, taxi, private: own }) => ({
      ...{ landmarkId, taxi: minorOf(taxi) as number, private: minorOf(own) as number },
    })),
    ...{ furtherKm: further, penalty: minorOf(penalty) as number },
  };
}

/** One amount of two tables. Without `old` it is new, without `now` it is gone. */
export type AleppoChange = {
  /** The point, or nothing for a kilometre and the penalty. */
  point?: { id: string; name: string };
  /** With `place` the point stands somewhere else now, and there are no amounts. */
  part: Vehicle | 'furtherKm' | 'penalty' | 'place';
  old: number | undefined;
  now: number | undefined;
};

type Compared = {
  points: (AleppoPointDraft & Point & { name: string })[];
  furtherKm: number;
  penalty: number;
};
/** So little is the same place: about ten centimetres. */
const SAME = 0.000_001;
export const isElsewhere = (one: Point, other: Point): boolean =>
  Math.abs(one.longitude - other.longitude) > SAME || Math.abs(one.latitude - other.latitude) > SAME;

export function aleppoChanges(before: Compared | undefined, after: Compared): AleppoChange[] {
  const ofPoint = ({ landmarkId, name }: Compared['points'][number]) => ({ id: landmarkId, name });
  const same = (one: { landmarkId: string }) => (other: { landmarkId: string }) =>
    one.landmarkId === other.landmarkId;
  const moved = after.points.filter((now) => {
    const old = before?.points.find(same(now));
    return old && isElsewhere(old, now);
  });
  const amounts = [
    ...after.points.flatMap((now) => {
      const old = before?.points.find(same(now));
      return VEHICLES.map((part) => ({ point: ofPoint(now), part, old: old?.[part], now: now[part] }));
    }),
    ...(before?.points ?? [])
      .filter((old) => !after.points.some(same(old)))
      .flatMap((old) =>
        VEHICLES.map((part) => ({ point: ofPoint(old), part, old: old[part], now: undefined })),
      ),
    ...(['furtherKm', 'penalty'] as const).map((part) => ({ part, old: before?.[part], now: after[part] })),
  ].filter(({ old, now }) => old !== now);
  return [
    ...moved.map((point) => ({
      point: ofPoint(point),
      part: 'place' as const,
      old: undefined,
      now: undefined,
    })),
    ...amounts,
  ];
}
