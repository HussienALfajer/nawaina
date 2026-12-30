// The map library and our own map (ADR-0004). Loaded only when a page shows a map, because it is as
// large as the rest of the panel.
import {
  addProtocol,
  type ExpressionSpecification,
  type GeoJSONSource,
  type LayerSpecification,
  Map as LibraryMap,
  removeProtocol,
  setWorkerUrl,
} from 'maplibre-gl';
import 'maplibre-gl/dist/maplibre-gl.css';
import workerUrl from 'maplibre-gl/dist/maplibre-gl-worker.mjs?url';
import { Protocol } from 'pmtiles';
import { placeColour } from '../List.tsx';
import { timeOf } from '../motion.ts';
import { textOf } from '../Text.tsx';

setWorkerUrl(workerUrl);

export type Point = { longitude: number; latitude: number };
export type NamedPoint = Point & { id: string; name: string; type: string };

/** The governorate and a little around it. Our map ends there. */
const ALL: [number, number, number, number] = [35.9, 34.9, 39.1, 37.4];
/** Room around what the view is on. */
const AROUND = 56;
/** The buttons to enlarge stand at the left, and no corner of an area may begin below them. */
const BESIDE_BUTTONS = 80;
/** The pin stands above its point. */
const ABOVE_PIN = 72;
const roomFor = (points: Point[], { clientHeight }: HTMLElement) => {
  // On a phone that lies on its side the map is low. What leaves no room for the points shows none of them.
  const share = Math.min(1, (clientHeight * 0.6) / (ABOVE_PIN + AROUND));
  const [top, bottom] = [ABOVE_PIN * share, AROUND * share];
  return points.length > 1
    ? { top, right: AROUND, bottom, left: BESIDE_BUTTONS }
    : { top: bottom, right: AROUND, bottom, left: AROUND };
};

/** What a colour of the look is at this moment, by day or by night, in a form that WebGL reads. */
function reader() {
  const probe = document.createElement('span');
  probe.hidden = true;
  document.body.append(probe);
  const colour = (name: string) => {
    probe.style.color = `var(${name.startsWith('--') ? name : `--${name}`})`;
    return getComputedStyle(probe).color;
  };
  const font = () => {
    probe.style.font = 'var(--type-office)';
    probe.style.fontWeight = '500';
    const { font, fontSize } = getComputedStyle(probe);
    return { font, size: Number.parseFloat(fontSize) };
  };
  return { colour, font, done: () => probe.remove() };
}

/** How wide each kind of road is, from a service road (0) to the road to Aleppo (4). */
const WIDTHS: [zoom: number, widths: number[]][] = [
  [9, [0, 0, 0.5, 1, 1.6]],
  [12, [0, 0.6, 1.6, 2.6, 4]],
  [14, [0.8, 2.6, 4.4, 6, 8]],
  [17, [7, 14, 20, 26, 32]],
];
const roadWidth = [
  'interpolate',
  ['exponential', 1.6],
  ['zoom'],
  ...WIDTHS.flatMap(([zoom, widths]) => [
    zoom,
    ['match', ['get', 'kind'], ...widths.slice(1).flatMap((width, kind) => [kind + 1, width]), widths[0]],
  ]),
] as unknown as ExpressionSpecification;

const layers = (colour: (name: string) => string): LayerSpecification[] => {
  const area = (id: string, name: string): LayerSpecification => ({
    ...{ id, type: 'fill', source: 'map', 'source-layer': id },
    paint: { 'fill-color': colour(name) },
  });
  return [
    { id: 'ground', type: 'background', paint: { 'background-color': colour('map-ground') } },
    area('green', 'map-green'),
    area('water', 'map-water'),
    area('building', 'bone'),
    {
      ...{ id: 'road', type: 'line', source: 'map', 'source-layer': 'road' },
      layout: { 'line-cap': 'round', 'line-join': 'round', 'line-sort-key': ['get', 'kind'] },
      paint: {
        'line-color': ['match', ['get', 'kind'], 4, colour('map-main-road'), colour('map-road')],
        'line-width': roadWidth,
      },
    },
    { id: 'zone', type: 'fill', source: 'zone', paint: { 'fill-color': colour('zone') } },
    {
      ...{ id: 'around', type: 'line', source: 'around' },
      paint: { 'line-color': colour('ink'), 'line-width': 2, 'line-dasharray': [2, 2] },
    },
    {
      ...{ id: 'zone-edge', type: 'line', source: 'zone' },
      layout: { 'line-join': 'round' },
      paint: { 'line-color': colour('zone-edge'), 'line-width': 3 },
    },
    // The way of a ride with an edge, so that it is seen on every road, and what was driven. That is narrower, so that
    // nobody needs the colours.
    ...[
      ['route', 'map-ground', 13],
      ['route', 'route', 8],
      ['driven', 'route-driven', 3],
    ].map(
      ([source, name, width]) =>
        ({
          ...{ id: `${source}-${name}`, type: 'line', source },
          layout: { 'line-cap': 'round', 'line-join': 'round' },
          paint: { 'line-color': colour(name as string), 'line-width': width },
        }) as LayerSpecification,
    ),
    {
      ...{ id: 'names', type: 'symbol', source: 'names' },
      layout: {
        'icon-image': ['get', 'picture'],
        'icon-anchor': 'top',
        'icon-offset': [0, -DOT],
        'icon-padding': 3,
        'symbol-sort-key': ['get', 'order'],
      },
    },
  ];
};

const DOT = 6;
/**
 * The dot of a place with its name below it. A map library can only write letters that somebody made
 * into its own files, and joins no Arabic ones without another program; a canvas does both by itself.
 */
function nameImage(name: string, type: string, look: ReturnType<typeof reader>) {
  const scale = Math.max(2, Math.ceil(devicePixelRatio));
  const { font, size } = look.font();
  const context = document.createElement('canvas').getContext('2d', { willReadFrequently: true });
  if (!context) return undefined;
  context.font = font;
  const width = Math.ceil(context.measureText(name).width) + 8;
  const height = Math.ceil(2 * DOT + size * 1.6);
  context.canvas.width = width * scale;
  context.canvas.height = height * scale;
  context.scale(scale, scale);
  Object.assign(context, { font, textAlign: 'center', textBaseline: 'middle', lineJoin: 'round' });
  const [middle, line] = [width / 2, 2 * DOT + size * 0.8];
  context.strokeStyle = look.colour('map-ground');
  context.lineWidth = 4;
  context.strokeText(name, middle, line);
  context.fillStyle = look.colour('ink');
  context.fillText(name, middle, line);
  context.beginPath();
  context.arc(middle, DOT, DOT - 1, 0, 2 * Math.PI);
  context.fillStyle = look.colour(placeColour(type));
  context.fill();
  context.lineWidth = 1.5;
  context.stroke();
  return { data: context.getImageData(0, 0, width * scale, height * scale), pixelRatio: scale };
}

const NOTHING = { type: 'FeatureCollection' as const, features: [] };
const areaOf = (points: Point[] | undefined) => {
  const [first] = points ?? [];
  if (!points || !first) return NOTHING;
  const ring = [...points, first].map(({ longitude, latitude }) => [longitude, latitude]);
  return { type: 'Polygon' as const, coordinates: [ring] };
};
const lineOf = (points: Point[] | undefined) =>
  points && points.length > 1
    ? {
        type: 'LineString' as const,
        coordinates: points.map(({ longitude, latitude }) => [longitude, latitude]),
      }
    : NOTHING;
const boundsOf = (points: Point[]): [number, number, number, number] => {
  const [x, y] = [points.map(({ longitude }) => longitude), points.map(({ latitude }) => latitude)];
  return [Math.min(...x), Math.min(...y), Math.max(...x), Math.max(...y)];
};

type Listener = {
  onBusy: (isBusy: boolean) => void;
  onMove: () => void;
  onPress: (at: Point) => void;
  onMissing: () => void;
};
export type CityMapEngine = ReturnType<typeof openMap>;

/** Draws into `container` until `close`. Throws where the device cannot draw a map. */
export function openMap(container: HTMLElement, view: Point[], on: Listener) {
  // A new one for each map: it remembers what it has read, and also what it could not read.
  const protocol = new Protocol();
  addProtocol('pmtiles', protocol.tile);
  let look = reader();
  const map = new LibraryMap({
    container,
    style: {
      version: 8,
      sources: {
        map: { type: 'vector', url: `pmtiles://${location.origin}/v1/map.pmtiles` },
        names: { type: 'geojson', data: NOTHING },
        zone: { type: 'geojson', data: NOTHING },
        around: { type: 'geojson', data: NOTHING },
        route: { type: 'geojson', data: NOTHING },
        driven: { type: 'geojson', data: NOTHING },
      },
      layers: layers(look.colour),
    },
    bounds: boundsOf(view),
    fitBoundsOptions: { padding: roomFor(view, container), maxZoom: 15.5 },
    maxBounds: ALL,
    maxZoom: 18.5,
    // The credit stands on the map as our own text.
    attributionControl: false,
    dragRotate: false,
    pitchWithRotate: false,
    touchPitch: false,
    // On a phone one finger moves the page, or nobody would get past the map.
    cooperativeGestures: matchMedia('(pointer: coarse)').matches,
    locale: {
      'Map.Title': textOf('mapMoves'),
      'CooperativeGesturesHandler.WindowsHelpText': textOf('mapWheel'),
      'CooperativeGesturesHandler.MacHelpText': textOf('mapWheel'),
      'CooperativeGesturesHandler.MobileHelpText': textOf('mapFingers'),
    },
  });
  map.touchZoomRotate.disableRotation();
  let hasDrawn = false;
  let isLoaded = false;
  let isClosed = false;
  let named: NamedPoint[] = [];
  const pictures = new Set<string>();

  map.once('load', () => {
    isLoaded = true;
  });
  // What the view is on stays in it when the map becomes larger or smaller, until somebody moves it by hand.
  let kept: { points: Point[]; maxZoom: number } | undefined = { points: view, maxZoom: 15.5 };
  const fit = (duration: number) => {
    if (!kept) return;
    const { points, maxZoom } = kept;
    map.fitBounds(boundsOf(points), { padding: roomFor(points, container), maxZoom, duration });
  };
  map.on('resize', () => fit(0));
  map.on('movestart', ({ originalEvent }) => {
    if (originalEvent instanceof Event) kept = undefined;
    on.onBusy(true);
  });
  map.on('dataloading', () => on.onBusy(true));
  map.on('move', on.onMove);
  map.on('idle', () => {
    hasDrawn = true;
    on.onBusy(false);
  });
  map.on('click', ({ lngLat }) => on.onPress({ longitude: lngLat.lng, latitude: lngLat.lat }));
  // A part that does not arrive later leaves a gap, and the rest of the map stays useful.
  map.on('error', () => {
    if (!hasDrawn && !isClosed) on.onMissing();
  });

  /** What is set before the map is there waits for it. */
  const whenReady = (act: () => void) => {
    const once = () => {
      if (!isClosed) act();
    };
    // `load` comes once. After it the map takes everything, also while it is still drawing.
    if (isLoaded) once();
    else map.once('load', once);
  };
  const setData = (source: string, data: Parameters<GeoJSONSource['setData']>[0]) =>
    whenReady(() => map.getSource<GeoJSONSource>(source)?.setData(data));

  const drawNames = async () => {
    const wanted = named;
    // Otherwise the first names are written in another font, for good.
    await document.fonts.load(look.font().font, 'نوينا').catch(() => {});
    whenReady(() => {
      if (wanted !== named) return;
      const night = look.colour('ink');
      const features = wanted.map(({ id, name, type, longitude, latitude }, order) => {
        const picture = `${night} ${type} ${name}`;
        if (!pictures.has(picture)) {
          const image = nameImage(name, type, look);
          if (image) map.addImage(picture, image.data, { pixelRatio: image.pixelRatio });
          pictures.add(picture);
        }
        const geometry = { type: 'Point' as const, coordinates: [longitude, latitude] };
        return { type: 'Feature' as const, geometry, properties: { id, picture, order } };
      });
      map.getSource<GeoJSONSource>('names')?.setData({ type: 'FeatureCollection', features });
    });
  };

  return {
    /** Where a point is in the container, in pixels, and back. */
    placeOf: ({ longitude, latitude }: Point) => map.project([longitude, latitude]),
    pointAt(x: number, y: number): Point {
      const { lng, lat } = map.unproject([x, y]);
      return { longitude: lng, latitude: lat };
    },
    /** Brings a point into the view, when it is outside. */
    show({ longitude, latitude }: Point) {
      if (map.getBounds().contains([longitude, latitude])) return;
      kept = undefined;
      map.panTo([longitude, latitude], { duration: timeOf('glide') });
    },
    zoom(by: 1 | -1) {
      kept = undefined;
      map.zoomTo(map.getZoom() + by, { duration: timeOf('glide') / 2 });
    },
    goTo(points: Point[]) {
      kept = { points, maxZoom: 16.5 };
      fit(timeOf('glide'));
    },
    setNames(places: NamedPoint[]) {
      named = places;
      drawNames();
    },
    setZone: (points: Point[] | undefined) => setData('zone', areaOf(points)),
    setAround: (points: Point[] | undefined) => setData('around', areaOf(points)),
    setRoute: (points: Point[] | undefined) => setData('route', lineOf(points)),
    setDriven: (points: Point[] | undefined) => setData('driven', lineOf(points)),
    /** After somebody turned the page dark or light. */
    wearLook() {
      look.done();
      look = reader();
      whenReady(() => {
        for (const { id, paint } of layers(look.colour) as { id: string; paint?: object }[]) {
          for (const [name, value] of Object.entries(paint ?? {})) {
            map.setPaintProperty(id, name as Parameters<typeof map.setPaintProperty>[1], value);
          }
        }
      });
      drawNames();
    },
    close() {
      isClosed = true;
      look.done();
      map.remove();
      removeProtocol('pmtiles');
    },
  };
}
