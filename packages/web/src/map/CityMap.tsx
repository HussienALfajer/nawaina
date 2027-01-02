import {
  type KeyboardEvent,
  type PointerEvent,
  type ReactNode,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
} from 'react';
import { Button } from '../Button.tsx';
import { Icon, type IconName } from '../Icon.tsx';
import { Nothing } from '../List.tsx';
import { Text, textOf } from '../Text.tsx';
import type { CityMapEngine, NamedPoint, Point } from './map-engine.ts';
import { useDark } from './use-dark.ts';
import './map.css';

export type { NamedPoint, Point };

/** Something that is somewhere, of which there may be many. */
export type Mark = {
  id: string;
  at: Point;
  /** A place stands still, and where nobody can press it the map below takes the press. */
  kind: 'car' | 'alarm' | 'place';
  icon: IconName;
  /** What it is, for a screen reader, and what stands below it. */
  name: string;
  label?: ReactNode;
  isStale?: boolean;
  isFree?: boolean;
  isChosen?: boolean;
  onPress?: (() => void) | undefined;
};

type Props = {
  /** The view goes to all of these whenever they change, and begins there. */
  view: Point[];
  names?: NamedPoint[] | undefined;
  /** Marked with a pin. */
  chosen?: Point | undefined;
  onPress?: ((at: Point) => void) | undefined;
  /** A line around an area, whose corners are pulled by hand or with the arrow keys. */
  zone?: Point[] | undefined;
  onZone?: ((points: Point[]) => void) | undefined;
  /** The corner that was pressed last, and who hears of the next one. */
  corner?: number | undefined;
  onCorner?: ((corner: number) => void) | undefined;
  /** The other border, only to look at. */
  around?: Point[] | undefined;
  /** Where the line is wrong. */
  mistake?: Point | undefined;
  /** The way of a ride, from its first point to its last, what of it was driven, and where the car is. */
  route?: Point[] | undefined;
  driven?: Point[] | undefined;
  car?: Point | undefined;
  /** The car was not heard of for a while. */
  isCarStale?: boolean | undefined;
  marks?: Mark[] | undefined;
  /** What the next press on the map moves. The arrow keys move it too. */
  moving?: { at: Point; name: string; onMove: (at: Point) => void } | undefined;
};

/** How far one press of an arrow key moves a corner, in pixels. With Shift it is a long step. */
const STEP = 4;
const ARROWS: Record<string, [number, number]> = {
  ArrowLeft: [-1, 0],
  ArrowRight: [1, 0],
  ArrowUp: [0, -1],
  ArrowDown: [0, 1],
};

/** Our own map of the city, by day and by night (ADR-0004). */
export function CityMap({
  view,
  names,
  chosen,
  onPress,
  zone,
  onZone,
  corner: pressed,
  onCorner,
  around,
  mistake,
  route,
  driven,
  car,
  isCarStale,
  marks,
  moving,
}: Props) {
  const container = useRef<HTMLDivElement>(null);
  const overlay = useRef<HTMLDivElement>(null);
  const [map, setMap] = useState<CityMapEngine>();
  const [isBusy, setBusy] = useState(true);
  const [isMissing, setMissing] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const isDark = useDark();

  /** Everything on the map that is no part of its picture stands where its point is. */
  const place = useRef(() => {});
  place.current = () => {
    if (!map) return;
    for (const element of overlay.current?.querySelectorAll<HTMLElement>('[data-at]') ?? []) {
      const at = element.dataset.at ?? '';
      const [longitude = 0, latitude = 0] = at.split(',').map(Number);
      const { x, y } = map.placeOf({ longitude, latitude });
      const { stoodAt } = element.dataset;
      // Only a new place of the car is driven to. Below a map that moves everything keeps its place at once.
      if (stoodAt !== at)
        element.dataset.glides = String(element.dataset.drives === 'true' && Boolean(stoodAt));
      else if (element.style.transform !== `translate(${x}px, ${y}px)`) element.dataset.glides = 'false';
      element.dataset.stoodAt = at;
      element.style.transform = `translate(${x}px, ${y}px)`;
    }
  };
  useLayoutEffect(() => place.current());

  const latest = useRef({ view, onPress });
  latest.current = { view, onPress };
  useEffect(() => {
    let opened: CityMapEngine | undefined;
    let isGone = false;
    const missing = () => {
      if (isGone) return;
      setMissing(true);
      setBusy(false);
    };
    import('./map-engine.ts')
      .then(({ openMap }) => {
        if (isGone || !container.current) return;
        opened = openMap(container.current, latest.current.view, {
          onBusy: setBusy,
          onMove: () => place.current(),
          onPress: (at) => latest.current.onPress?.(at),
          onMissing: missing,
        });
        setMap(opened);
      })
      .catch(missing);
    return () => {
      isGone = true;
      opened?.close();
      setMap(undefined);
    };
  }, [attempt]);

  const isFirstView = useRef(true);
  const target = JSON.stringify(view);
  useEffect(() => {
    if (!map) return;
    if (isFirstView.current) isFirstView.current = false;
    else map.goTo(view);
  }, [map, target]);
  useEffect(() => map?.setNames(names ?? []), [map, names]);
  useEffect(() => map?.setZone(zone), [map, zone]);
  useEffect(() => map?.setAround(around), [map, around]);
  useEffect(() => map?.setRoute(route), [map, route]);
  useEffect(() => map?.setDriven(driven), [map, driven]);
  const worn = useRef(isDark);
  useEffect(() => {
    if (worn.current !== isDark) map?.wearLook();
    worn.current = isDark;
  }, [map, isDark]);

  /** Moves one corner to a place on the screen. */
  const pull = (corner: number, x: number, y: number) => {
    if (!map || !zone) return;
    const to = map.pointAt(x, y);
    onZone?.(zone.map((point, at) => (at === corner ? to : point)));
  };
  const pullByHand = (corner: number) => (event: PointerEvent<HTMLButtonElement>) => {
    if (!event.currentTarget.hasPointerCapture(event.pointerId)) return;
    const box = container.current?.getBoundingClientRect();
    // A hand may leave the map, and the corner stays at its edge.
    const inside = (value: number, most: number) => Math.min(Math.max(value, 6), most - 6);
    if (box)
      pull(corner, inside(event.clientX - box.x, box.width), inside(event.clientY - box.y, box.height));
  };
  const byKey =
    (point: Point | undefined, moveTo: (x: number, y: number) => void) => (event: KeyboardEvent) => {
      const [right = 0, down = 0] = ARROWS[event.key] ?? [];
      if (!map || !point || (!right && !down)) return;
      event.preventDefault();
      const { x, y } = map.placeOf(point);
      const step = event.shiftKey ? 8 * STEP : STEP;
      moveTo(x + right * step, y + down * step);
    };

  return (
    <section className="city-map" aria-label={textOf('map')} aria-busy={isBusy}>
      <div ref={container} className="city-map-picture" dir="ltr" />
      <div ref={overlay} className="city-map-overlay" dir="ltr">
        {map && (
          <>
            {chosen && (
              <At point={chosen}>
                <span className="map-pin">
                  <Icon name="place" />
                </span>
              </At>
            )}
            {route?.[0] && (
              <At point={route[0]}>
                <span className="map-start" />
              </At>
            )}
            {car && (
              <At point={car} glides>
                <span
                  className="map-car"
                  data-stale={isCarStale === true}
                  role="img"
                  aria-label={textOf(isCarStale ? 'carWasHere' : 'carHere')}
                >
                  <Icon name="taxi" />
                </span>
              </At>
            )}
            {marks?.map((mark) => (
              <At key={mark.id} point={mark.at} glides>
                <MarkHere {...mark} />
              </At>
            ))}
            {moving && (
              <At point={moving.at}>
                <button
                  type="button"
                  className="map-handle"
                  aria-label={textOf('moveWithArrows', { name: moving.name })}
                  onKeyDown={byKey(moving.at, (x, y) => moving.onMove(map.pointAt(x, y)))}
                />
              </At>
            )}
            {mistake && (
              <At point={mistake}>
                <span className="map-mistake" role="img" aria-label={textOf('mistakeHere')}>
                  <Icon name="close" />
                </span>
              </At>
            )}
            {onZone &&
              zone?.map((point, corner) => (
                <At key={corner} point={point}>
                  <button
                    type="button"
                    className="map-corner"
                    data-pressed={corner === pressed}
                    onFocus={() => {
                      onCorner?.(corner);
                      // Whoever comes with the keyboard may have enlarged another part of the map.
                      map.show(point);
                    }}
                    aria-label={textOf('corner', { number: corner + 1, count: zone.length })}
                    onPointerDown={(event) => event.currentTarget.setPointerCapture(event.pointerId)}
                    onPointerMove={pullByHand(corner)}
                    onKeyDown={byKey(point, (x, y) => pull(corner, x, y))}
                  />
                </At>
              ))}
          </>
        )}
      </div>
      {isMissing ? (
        <div className="city-map-missing">
          <Nothing
            picture={<Icon name="warning" />}
            title={<Text id="mapMissing" />}
            text={<Text id="mapMissingWhat" />}
          >
            <Button
              kind="secondary"
              onPress={() => {
                setMissing(false);
                setBusy(true);
                isFirstView.current = true;
                setAttempt(attempt + 1);
              }}
            >
              {textOf('retry')}
            </Button>
          </Nothing>
        </div>
      ) : (
        <div className="map-buttons">
          <button type="button" aria-label={textOf('zoomIn')} onClick={() => map?.zoom(1)}>
            <Icon name="plus" />
          </button>
          <button type="button" aria-label={textOf('zoomOut')} onClick={() => map?.zoom(-1)}>
            <Icon name="minus" />
          </button>
        </div>
      )}
      <a
        className="map-credit"
        dir="ltr"
        href="https://www.openstreetmap.org/copyright"
        target="_blank"
        rel="noreferrer"
      >
        <Text id="mapCredit" />
      </a>
    </section>
  );
}

function MarkHere({ kind, icon, name, label, isStale, isFree, isChosen, onPress }: Mark) {
  const look = {
    ...{ className: 'map-mark', 'aria-label': name, 'data-kind': kind },
    ...{ 'data-stale': isStale === true, 'data-free': isFree === true, 'data-chosen': isChosen === true },
  };
  const inside = (
    <>
      <Icon name={icon} />
      {label && <span className="map-label">{label}</span>}
    </>
  );
  return onPress ? (
    <button type="button" aria-pressed={isChosen === true} {...look} onClick={onPress}>
      {inside}
    </button>
  ) : (
    <span role="img" {...look}>
      {inside}
    </span>
  );
}

/**
 * Its middle is on the point. `place` above moves it, without React, while the map moves. What drives glides to its
 * next place, but follows the map at once.
 */
const At = ({
  point: { longitude, latitude },
  glides = false,
  children,
}: {
  point: Point;
  glides?: boolean;
  children: ReactNode;
}) => (
  <div className="at-point" data-at={`${longitude},${latitude}`} data-drives={glides}>
    {children}
  </div>
);
