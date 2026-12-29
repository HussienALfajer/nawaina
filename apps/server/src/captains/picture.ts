// Lets only a real JPEG or WebP in, and of it only what draws the picture: the place where it was taken, the
// name of the phone and whatever hangs behind the end stay out.
import { ProblemError } from '../http/problem.ts';

const LONGEST_SIDE = 1_600;

const unreadable = () => new ProblemError(400, 'picture_unreadable', 'This is no JPEG and no WebP');
const tooLarge = (title: string) => new ProblemError(413, 'picture_too_large', title);
const checkSides = (width: number, height: number): void => {
  if (width === 0 || height === 0) throw unreadable();
  if (Math.max(width, height) > LONGEST_SIDE) throw tooLarge(`A side has more than ${LONGEST_SIDE} points`);
};

const isIn = (marker: number, least: number, most: number) => marker >= least && marker <= most;

function cleanJpeg(bytes: Buffer): Buffer {
  const kept = [bytes.subarray(0, 2)];
  let at = 2;
  let hasSize = false;
  let hasPicture = false;
  while (at + 1 < bytes.length) {
    if (bytes[at] !== 0xff) throw unreadable();
    const marker = bytes[at + 1] as number;
    if (marker === 0xff) {
      at += 1;
      continue;
    }
    if (marker === 0xd9) {
      if (!hasSize || !hasPicture) throw unreadable();
      return Buffer.concat([...kept, bytes.subarray(at, at + 2)]);
    }
    if (at + 4 > bytes.length) throw unreadable();
    const length = bytes.readUInt16BE(at + 2);
    const end = at + 2 + length;
    if (length < 2 || end > bytes.length) throw unreadable();
    const segment = bytes.subarray(at, end);
    // How the picture is packed. Not the kinds that no browser opens.
    if (isIn(marker, 0xc0, 0xc2)) {
      if (length < 9 || hasSize) throw unreadable();
      checkSides(segment.readUInt16BE(7), segment.readUInt16BE(5));
      hasSize = true;
      kept.push(segment);
    } else if (marker === 0xda) {
      if (!hasSize) throw unreadable();
      let after = end;
      // The picture itself runs to the next marker that is no part of it.
      while (
        after + 1 < bytes.length &&
        (bytes[after] !== 0xff || bytes[after + 1] === 0 || isIn(bytes[after + 1] as number, 0xd0, 0xd7))
      ) {
        after += 1;
      }
      kept.push(bytes.subarray(at, after));
      hasPicture = true;
      at = after;
      continue;
    } else if (marker === 0xc4 || marker === 0xdb || marker === 0xdd) kept.push(segment);
    else if (marker === 0xe0 && segment.toString('latin1', 4, 9) === 'JFIF\0' && length >= 16) {
      // Without the small picture that may stand inside.
      const head = Buffer.from(segment.subarray(0, 18));
      head.writeUInt16BE(16, 2);
      head.writeUInt16BE(0, 16);
      kept.push(head);
    } else if (marker === 0xee && segment.toString('latin1', 4, 9) === 'Adobe') kept.push(segment);
    else if (isIn(marker, 0xc3, 0xcf) || !isIn(marker, 0xe0, 0xfe)) throw unreadable();
    at = end;
  }
  // It stops in the middle.
  throw unreadable();
}

const ALPHA = 0x10;
const ANIMATED = 0x02;

function cleanWebp(bytes: Buffer): Buffer {
  const end = 8 + bytes.readUInt32LE(4);
  if (end > bytes.length) throw unreadable();
  const kept: Buffer[] = [];
  let pictures = 0;
  for (let at = 12; at + 8 <= end; ) {
    const name = bytes.toString('latin1', at, at + 4);
    const size = bytes.readUInt32LE(at + 4);
    const next = at + 8 + size + (size % 2);
    if (next > end) throw unreadable();
    const chunk = Buffer.from(bytes.subarray(at, next));
    if (name === 'VP8X') {
      const flags = chunk[8] ?? 0;
      if (size < 10 || flags & ANIMATED || kept.length > 0) throw unreadable();
      checkSides(chunk.readUIntLE(12, 3) + 1, chunk.readUIntLE(15, 3) + 1);
      chunk[8] = flags & ALPHA;
      kept.push(chunk);
    } else if (name === 'VP8 ') {
      if (size < 10 || chunk.readUIntBE(11, 3) !== 0x9d012a) throw unreadable();
      checkSides(chunk.readUInt16LE(14) & 0x3fff, chunk.readUInt16LE(16) & 0x3fff);
      pictures += 1;
      kept.push(chunk);
    } else if (name === 'VP8L') {
      if (size < 5 || chunk[8] !== 0x2f) throw unreadable();
      const sides = chunk.readUInt32LE(9);
      checkSides((sides & 0x3fff) + 1, ((sides >>> 14) & 0x3fff) + 1);
      pictures += 1;
      kept.push(chunk);
    } else if (name === 'ALPH') kept.push(chunk);
    at = next;
  }
  if (pictures !== 1) throw unreadable();
  const body = Buffer.concat(kept);
  const head = Buffer.from(bytes.subarray(0, 12));
  head.writeUInt32LE(4 + body.length, 4);
  return Buffer.concat([head, body]);
}

/** What a picture is, whatever its sender calls it. */
export const typeOf = (picture: Buffer): 'image/jpeg' | 'image/webp' | undefined =>
  picture.toString('latin1', 0, 3) === '\xff\xd8\xff'
    ? 'image/jpeg'
    : picture.toString('latin1', 0, 4) === 'RIFF' && picture.toString('latin1', 8, 12) === 'WEBP'
      ? 'image/webp'
      : undefined;

/** The picture and nothing else, or a refusal. */
export function cleanPicture(bytes: Buffer, mostBytes: number): Buffer {
  if (bytes.length > mostBytes) throw tooLarge(`A picture has at most ${mostBytes / 1024} KB`);
  const type = typeOf(bytes);
  if (!type) throw unreadable();
  return type === 'image/jpeg' ? cleanJpeg(bytes) : cleanWebp(bytes);
}
