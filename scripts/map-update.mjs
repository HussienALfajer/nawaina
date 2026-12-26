// pnpm map:update [--extract <file.osm.pbf>]
// Makes the map package, the routing data and the list of places from the newest extract of Syria, or
// from one that is there already. `pnpm start` uses them from its next start on and adds new places to
// those that wait for the owner.
import { createHash } from 'node:crypto';
import { createReadStream, createWriteStream, existsSync } from 'node:fs';
import { mkdir, rename, rm } from 'node:fs/promises';
import { resolve } from 'node:path';
import { Readable } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import { parseArgs } from 'node:util';
import { buildMap, chooseMap, FOLDER } from './map.mjs';
import { dockerProblem } from './run.mjs';

const SOURCE = 'https://download.geofabrik.de/asia/syria-latest.osm.pbf';

function stop(problem) {
  console.error(`✗ ${problem}`);
  process.exit(1);
}

async function md5(path) {
  const hash = createHash('md5');
  await pipeline(createReadStream(path), hash);
  return hash.digest('hex');
}

/** The newest extract, downloaded only when it is another one than last time. */
async function download() {
  const file = resolve(FOLDER, 'syria.osm.pbf');
  await mkdir(FOLDER, { recursive: true });
  const get = async (url) => {
    const answer = await fetch(url);
    if (!answer.ok) throw new Error(`${url} answered ${answer.status}`);
    return answer;
  };
  const [wanted] = (await (await get(`${SOURCE}.md5`)).text()).split(/\s/);
  if (existsSync(file) && (await md5(file)) === wanted) return file;
  console.log('The extract of Syria is downloaded…');
  const unfinished = `${file}.part`;
  try {
    await pipeline(Readable.fromWeb((await get(SOURCE)).body), createWriteStream(unfinished));
    if ((await md5(unfinished)) !== wanted) throw new Error('It did not arrive complete');
    await rename(unfinished, file);
  } finally {
    await rm(unfinished, { force: true });
  }
  return file;
}

let given;
try {
  given = parseArgs({ options: { extract: { type: 'string' } } }).values.extract;
} catch {
  stop('It goes like this: pnpm map:update, or pnpm map:update --extract <file.osm.pbf>');
}
if (given && !existsSync(given)) stop(`There is no file ${given}.`);
const problem = await dockerProblem();
if (problem) stop(problem);

const extract = given
  ? resolve(given)
  : await download().catch(({ message, cause }) =>
      stop(
        `The extract could not be downloaded (${cause?.message ?? message}). Nothing was changed. Try again later, or download ${SOURCE} yourself and name it with --extract.`,
      ),
    );
const size = (bytes) => `${(bytes / 1_000_000).toFixed(1)} MB`;
try {
  const map = await buildMap(extract);
  await chooseMap(map);
  console.log(`${map.isNew ? '✓ Built' : '✓ Nothing changed: this was built before'}. The open map as it was on ${map.date.slice(0, 10)}.
  Map package:   ${size(map.sizes.map)}
  Routing data:  ${size(map.sizes.routes)}
  Places:        ${map.places} (${size(map.sizes.places)})
  \`pnpm start\` uses them from its next start on. New places wait for your answer in the panel.`);
  if (map.sizes.map > 40_000_000) {
    console.log('! The map package is above 40 MB: too large to be inside the apps (S-013).');
  }
} catch (error) {
  stop(`The map could not be built, and the one before stays.\n${error.message}`);
}
