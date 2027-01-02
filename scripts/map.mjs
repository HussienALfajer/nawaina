// The map package, the routing data and the first list of places, all from one extract (ADR-0004).
// `node scripts/map.mjs` builds them from the small extract of the project and prints where they are;
// the tests use that. For people: `pnpm map:update` (scripts/map-update.mjs).
import { createHash, randomUUID } from 'node:crypto';
import { createReadStream, existsSync } from 'node:fs';
import { copyFile, mkdir, readdir, readFile, rename, rm, stat, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { pipeline } from 'node:stream/promises';
import { dateOf, found } from './map/osm.mjs';
import { output, root } from './run.mjs';

const RECIPE = resolve(root, 'scripts/map');
export const SMALL_EXTRACT = resolve(RECIPE, 'azaz.osm.pbf');
/** Ignored by Git. Kept between builds: nothing here is made twice. A test names one of its own. */
export const FOLDER = process.env.MAP_BUILDS || resolve(root, 'build/map');
const CURRENT = resolve(FOLDER, 'current.json');

/** The program that packs the map. A version by its content, because this project names none. */
const TILEMAKER =
  'ghcr.io/systemed/tilemaker@sha256:71f65be841445a69bae9bbb1fd30cd2809686d705d3f47682508f8a33851d51c';

/** West, south, east, north. The map is of the governorate; the places are of Azaz with its villages, and of Aleppo. */
const GOVERNORATE = [36.5, 35.3, 38.5, 36.95];
const CITIES = [
  { city: 'azaz', box: [36.9, 36.48, 37.2, 36.64], middle: [37.0447, 36.5862] },
  { city: 'aleppo', box: [37.02, 36.14, 37.26, 36.29], middle: [37.1606, 36.2] },
];

/** The routing server, in the version that `pnpm start` runs, because both share the format of the data. */
async function routingImage() {
  const image = /^\s*image: (ghcr\.io\/project-osrm\/\S+)$/m.exec(
    await readFile(resolve(root, 'compose.yaml'), 'utf8'),
  )?.[1];
  if (!image) throw new Error('compose.yaml names no routing server');
  return image;
}

/** What of the open map is a place that people go to, and which type of packages/brand it wears. */
const TYPES = {
  amenity: {
    ...{ hospital: 'hospital', clinic: 'hospital', pharmacy: 'pharmacy' },
    ...{ school: 'school', kindergarten: 'school', university: 'university', college: 'university' },
    ...{ marketplace: 'market', restaurant: 'restaurant', cafe: 'restaurant', fast_food: 'restaurant' },
    ...{ bus_station: 'bus_station', townhall: 'public_office', courthouse: 'public_office' },
    ...{ police: 'public_office', fire_station: 'public_office', post_office: 'public_office' },
    public_building: 'public_office',
  },
  shop: { mall: 'market', supermarket: 'market' },
  office: { government: 'public_office' },
  tourism: { hotel: 'hotel', guest_house: 'hotel', museum: 'landmark', attraction: 'landmark' },
  historic: {
    castle: 'landmark',
    archaeological_site: 'landmark',
    monument: 'landmark',
    memorial: 'landmark',
  },
  leisure: { park: 'park', garden: 'park', stadium: 'landmark' },
  place: { town: 'unknown', village: 'unknown', hamlet: 'unknown', suburb: 'unknown', square: 'landmark' },
  junction: { roundabout: 'landmark' },
  aeroway: { aerodrome: 'airport' },
};
/** In Aleppo only what somebody from Azaz rides to. Every mosque and shop there would be a thousand questions more. */
const OF_ALEPPO = new Set([
  ...[
    'bus_station',
    'airport',
    'hospital',
    'university',
    'public_office',
    'landmark',
    'market',
    'park',
    'hotel',
  ],
]);
function typeOf(tags) {
  if (!nameOf(tags)) return undefined;
  if (tags.amenity === 'place_of_worship') return tags.religion === 'christian' ? 'church' : 'mosque';
  for (const [key, types] of Object.entries(TYPES)) if (types[tags[key]]) return types[tags[key]];
  return undefined;
}
const nameOf = (tags) => (tags['name:ar'] ?? tags.name ?? '').replace(/\s+/g, ' ').trim().slice(0, 80);

/** Metres, near enough to put places in order. */
const apart = ([a, b], [c, d]) => Math.hypot((a - c) * 89_400, (b - d) * 111_000);

/** Azaz first, and each city from its middle outwards, so that the owner begins with what people ask for most. */
async function placesIn(extract) {
  const all = await found(extract, typeOf);
  return CITIES.flatMap(({ city, box, middle }) => {
    const sorted = all
      .filter(({ at: [x, y] }) => x >= box[0] && y >= box[1] && x <= box[2] && y <= box[3])
      .filter(({ type, tags }) => city === 'azaz' || OF_ALEPPO.has(type) || tags.place === 'suburb')
      .map(({ id, type, tags, at }) => ({
        ...{ osmId: id, city },
        name: nameOf(tags),
        type,
        longitude: Number(at[0].toFixed(6)),
        latitude: Number(at[1].toFixed(6)),
      }))
      .sort(
        (a, b) =>
          apart([a.longitude, a.latitude], middle) - apart([b.longitude, b.latitude], middle) ||
          a.osmId.localeCompare(b.osmId),
      );
    // The open map often has the building and its door under one name.
    return sorted.filter(
      (place, at) =>
        !sorted
          .slice(0, at)
          .some(
            (other) =>
              other.name === place.name &&
              apart([other.longitude, other.latitude], [place.longitude, place.latitude]) < 300,
          ),
    );
  });
}

/** A program in a container that sees this folder and no network. Its files belong to whoever builds. */
const inContainer = (image, folder, args) =>
  output('docker', [
    ...['run', '--rm', '--network', 'none'],
    ...(process.getuid ? ['--user', `${process.getuid()}:${process.getgid()}`] : []),
    ...['--volume', `${folder}:/data`, '--volume', `${RECIPE}:/recipe:ro`],
    image,
    ...args,
  ]);

async function hashOf(...parts) {
  const hash = createHash('sha256');
  for (const part of parts) {
    if (existsSync(part)) await pipeline(createReadStream(part), hash, { end: false });
    else hash.update(part);
  }
  return hash.digest('hex').slice(0, 16);
}

async function sizeOf(path) {
  const about = await stat(path);
  if (!about.isDirectory()) return about.size;
  const sizes = await Promise.all((await readdir(path)).map((name) => sizeOf(resolve(path, name))));
  return sizes.reduce((sum, size) => sum + size, 0);
}

/**
 * Builds everything from one extract, once: the folder is named after what goes in, and what is there
 * already stays as it is. Two builds at the same moment do not disturb each other.
 * @returns {Promise<{ folder: string, isNew: boolean, date: string, places: number, sizes: Record<'map' | 'routes' | 'places', number> }>}
 */
export async function buildMap(extract) {
  const routing = await routingImage();
  const recipe = ['tiles.json', 'tiles.lua', 'osm.mjs'].map((name) => resolve(RECIPE, name));
  const key = await hashOf(extract, ...recipe, resolve(import.meta.filename), TILEMAKER, routing);
  const folder = resolve(FOLDER, key);
  const about = async (isNew) => ({
    folder,
    isNew,
    ...JSON.parse(await readFile(resolve(folder, 'about.json'), 'utf8')),
  });
  if (existsSync(folder)) return about(false);

  const unfinished = resolve(FOLDER, `${key}.${randomUUID()}.part`);
  const routes = resolve(unfinished, 'routes');
  await mkdir(routes, { recursive: true });
  try {
    await copyFile(extract, resolve(routes, 'extract.osm.pbf'));
    const date = await dateOf(extract);
    const data = '/data/routes/extract';
    const [places] = await Promise.all([
      placesIn(extract),
      inContainer(TILEMAKER, unfinished, [
        ...[`${data}.osm.pbf`, '--output', '/data/map.pmtiles', '--bbox', GOVERNORATE.join()],
        ...['--config', '/recipe/tiles.json', '--process', '/recipe/tiles.lua'],
      ]),
      (async () => {
        await inContainer(routing, unfinished, ['osrm-extract', '-p', '/opt/car.lua', `${data}.osm.pbf`]);
        await inContainer(routing, unfinished, ['osrm-partition', `${data}.osrm`]);
        await inContainer(routing, unfinished, ['osrm-customize', `${data}.osrm`]);
      })(),
    ]);
    await rm(resolve(routes, 'extract.osm.pbf'));
    await writeFile(resolve(unfinished, 'places.json'), `${JSON.stringify(places, null, 1)}\n`);
    const sizes = {
      map: await sizeOf(resolve(unfinished, 'map.pmtiles')),
      routes: await sizeOf(routes),
      places: await sizeOf(resolve(unfinished, 'places.json')),
    };
    await writeFile(
      resolve(unfinished, 'about.json'),
      JSON.stringify({ date, places: places.length, sizes }),
    );
    // Only now under its name. Whoever was faster has made the same.
    await rename(unfinished, folder).catch((error) => {
      if (!existsSync(folder)) throw error;
    });
  } finally {
    await rm(unfinished, { recursive: true, force: true, maxRetries: 5 });
  }
  return about(true);
}

/** From now on `pnpm start` uses this one. */
export const chooseMap = async ({ folder }) => {
  await writeFile(CURRENT, `${JSON.stringify({ folder })}\n`);
};

/** What `pnpm map:update` made last, or else Azaz from the small extract of the project. */
export async function currentMap() {
  if (existsSync(CURRENT)) {
    const { folder } = JSON.parse(await readFile(CURRENT, 'utf8'));
    if (existsSync(resolve(folder, 'about.json'))) return { folder };
  }
  return buildMap(SMALL_EXTRACT);
}

if (import.meta.main) console.log(JSON.stringify(await buildMap(process.argv[2] ?? SMALL_EXTRACT)));
