// Writes the sound of a new order for the captain app: three rising notes of a bell, then a breath. Nobody else's
// sound, so it needs no licence. Run it again only to change the sound: `node scripts/order-sound.mjs`.
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';

const RATE = 16_000;
const ROUND = 1.8;
/** From when, which note in hertz, and how long it rings on. */
const NOTES = [
  [0, 659.3, 0.5],
  [0.16, 830.6, 0.5],
  [0.32, 987.8, 0.8],
  [0.8, 830.6, 0.4],
  [0.96, 1318.5, 0.9],
];
/** A bell: the note itself and quieter ones above it, which fade sooner. */
const PARTS = [
  [1, 1],
  [2, 0.45],
  [3, 0.2],
  [4.2, 0.12],
];

function wave() {
  const all = new Float64Array(RATE * ROUND);
  for (const [from, note, long] of NOTES) {
    for (let at = 0; at < (long + 0.1) * RATE && from * RATE + at < all.length; at += 1) {
      const time = at / RATE;
      const begins = Math.min(1, time / 0.004);
      for (const [times, loud] of PARTS) {
        const fades = Math.exp((-4.5 * times ** 0.5 * time) / long);
        all[Math.round(from * RATE) + at] +=
          begins * fades * loud * Math.sin(2 * Math.PI * note * times * time);
      }
    }
  }
  // The end meets the beginning without a click.
  for (let at = 0; at < 400; at += 1) all[all.length - 1 - at] *= at / 400;
  const loudest = all.reduce((most, one) => Math.max(most, Math.abs(one)), 0);
  return all.map((one) => (one / loudest) * 0.92);
}

function write(path, rounds) {
  const one = wave();
  const bytes = Buffer.alloc(44 + one.length * rounds * 2);
  bytes.write('RIFF', 0);
  bytes.writeUInt32LE(bytes.length - 8, 4);
  bytes.write('WAVEfmt ', 8);
  bytes.writeUInt32LE(16, 16);
  bytes.writeUInt16LE(1, 20);
  bytes.writeUInt16LE(1, 22);
  bytes.writeUInt32LE(RATE, 24);
  bytes.writeUInt32LE(RATE * 2, 28);
  bytes.writeUInt16LE(2, 32);
  bytes.writeUInt16LE(16, 34);
  bytes.write('data', 36);
  bytes.writeUInt32LE(bytes.length - 44, 40);
  for (let at = 0; at < one.length * rounds; at += 1)
    bytes.writeInt16LE(Math.round(one[at % one.length] * 32_767), 44 + at * 2);
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, bytes);
}

// Android plays it again and again. An iPhone plays the sound of a message once, so it holds the whole time there.
write('apps/captain/android/app/src/main/res/raw/order.wav', 1);
write('apps/captain/ios/Runner/order.wav', 8);
