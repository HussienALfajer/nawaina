// Reads the few things of an OpenStreetMap extract (.osm.pbf) that the list of places needs. The format:
// https://wiki.openstreetmap.org/wiki/PBF_Format
import { open } from 'node:fs/promises';
import { promisify } from 'node:util';
import { inflate } from 'node:zlib';

const unzip = promisify(inflate);
const text = new TextDecoder();

/** One message of Protocol Buffers. Its numbers stay below 2^53, also the IDs of OpenStreetMap. */
class Message {
  #bytes;
  #at = 0;
  constructor(bytes) {
    this.#bytes = bytes;
  }
  get #more() {
    return this.#at < this.#bytes.length;
  }
  #varint() {
    let value = 0;
    for (let factor = 1; ; factor *= 128) {
      if (!this.#more) throw new Error('The extract ends in the middle of a number');
      const byte = this.#bytes[this.#at++];
      value += (byte & 127) * factor;
      if (byte < 128) return value;
    }
  }
  /** Its fields, one after the other: numbers as numbers, everything else as bytes. */
  *fields() {
    while (this.#more) {
      const tag = this.#varint();
      const kind = tag & 7;
      if (kind === 0) yield [tag >>> 3, this.#varint()];
      else {
        const length = kind === 2 ? this.#varint() : kind === 1 ? 8 : 4;
        if (this.#at + length > this.#bytes.length) throw new Error('The extract is cut off');
        this.#at += length;
        yield [tag >>> 3, this.#bytes.subarray(this.#at - length, this.#at)];
      }
    }
  }
  *numbers() {
    while (this.#more) yield this.#varint();
  }
}

const signed = (value) => (value % 2 ? -(value + 1) / 2 : value / 2);
const numbers = (bytes) => [...new Message(bytes ?? []).numbers()];
/** Each number says how far it is from the one before. */
const steps = (bytes) => {
  let sum = 0;
  return numbers(bytes).map((step) => (sum += signed(step)));
};

/** The blocks of the file, unzipped, one after the other: an extract of a country does not fit in memory. */
async function* blocks(path) {
  const file = await open(path);
  try {
    let at = 0;
    const read = async (length) => {
      const { bytesRead, buffer } = await file.read(Buffer.alloc(length), 0, length, at);
      at += bytesRead;
      return buffer.subarray(0, bytesRead);
    };
    for (let size = await read(4); size.length > 0; size = await read(4)) {
      const header = Object.fromEntries(new Message(await read(size.readUInt32BE())).fields());
      const blob = Object.fromEntries(new Message(await read(header[3])).fields());
      if (!blob[1] && !blob[3]) throw new Error('The extract is packed in a way that is not known here');
      yield { type: text.decode(header[1]), bytes: blob[1] ?? (await unzip(blob[3])) };
    }
  } finally {
    await file.close();
  }
}

/** When the extract was true, as ISO 8601. */
export async function dateOf(path) {
  for await (const { type, bytes } of blocks(path)) {
    const date = type === 'OSMHeader' && Object.fromEntries(new Message(bytes).fields())[32];
    if (!date) break;
    return new Date(date * 1000).toISOString();
  }
  throw new Error('The extract does not say when it was made');
}

function* primitives(bytes, { nodes, ways }) {
  let strings = [];
  const groups = [];
  let [granularity, latitudeOffset, longitudeOffset] = [100, 0, 0];
  for (const [field, value] of new Message(bytes).fields()) {
    if (field === 1) strings = [...new Message(value).fields()].map(([, string]) => string);
    else if (field === 2) groups.push(value);
    else if (field === 17) granularity = value;
    else if (field === 19) latitudeOffset = value;
    else if (field === 20) longitudeOffset = value;
  }
  const word = (at) => text.decode(strings[at]);
  const degrees = (value, offset) => (offset + granularity * value) / 1e9;
  const tagsOf = (keys, values) => Object.fromEntries(keys.map((key, at) => [word(key), word(values[at])]));
  for (const group of groups) {
    for (const [field, value] of new Message(group).fields()) {
      if (field === 1 && nodes) {
        const node = Object.fromEntries(new Message(value).fields());
        yield {
          id: signed(node[1]),
          tags: tagsOf(numbers(node[2]), numbers(node[3])),
          at: [degrees(signed(node[9]), longitudeOffset), degrees(signed(node[8]), latitudeOffset)],
        };
      } else if (field === 2 && nodes) {
        const dense = Object.fromEntries(new Message(value).fields());
        const [ids, latitudes, longitudes] = [dense[1], dense[8], dense[9]].map(steps);
        const words = numbers(dense[10]);
        let next = 0;
        for (const [index, id] of ids.entries()) {
          const tags = {};
          for (; words[next]; next += 2) tags[word(words[next])] = word(words[next + 1]);
          next += 1;
          const at = [degrees(longitudes[index], longitudeOffset), degrees(latitudes[index], latitudeOffset)];
          yield { id, tags, at };
        }
      } else if (field === 3 && ways) {
        const way = Object.fromEntries(new Message(value).fields());
        yield { id: way[1], tags: tagsOf(numbers(way[2]), numbers(way[3])), nodes: steps(way[8]) };
      }
    }
  }
}

async function* all(path, wanted) {
  for await (const { type, bytes } of blocks(path)) {
    if (type === 'OSMData') yield* primitives(bytes, wanted);
  }
}

/**
 * What `typeOf` recognises by its tags, with its middle: `{ id: 'way/12', type, tags, at: [lng, lat] }`.
 * The file is read twice, because the points of an area are far from the area.
 */
export async function found(path, typeOf) {
  const areas = [];
  const corners = new Map();
  for await (const { id, tags, nodes } of all(path, { ways: true })) {
    const type = typeOf(tags);
    if (!type) continue;
    areas.push({ id: `way/${id}`, type, tags, nodes });
    for (const node of nodes) corners.set(node, undefined);
  }
  const points = [];
  for await (const { id, tags, at } of all(path, { nodes: true })) {
    if (corners.has(id)) corners.set(id, at);
    const type = typeOf(tags);
    if (type) points.push({ id: `node/${id}`, type, tags, at });
  }
  const middle = (nodes) => {
    const known = nodes.map((node) => corners.get(node)).filter(Boolean);
    return [0, 1].map((axis) => {
      const all = known.map((at) => at[axis]);
      return (Math.min(...all) + Math.max(...all)) / 2;
    });
  };
  return [...points, ...areas.map(({ nodes, ...area }) => ({ ...area, at: middle(nodes) }))];
}
