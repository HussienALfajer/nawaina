// The sound of an alarm. It is calculated here, so there is no file that could fail to arrive.
import { useSyncExternalStore } from 'react';

/** Two tones, one after the other, and a breath. It repeats until somebody stops it. */
const SECONDS = 1.6;
const TONES = [
  { from: 0, to: 0.3, hertz: 880 },
  { from: 0.32, to: 0.62, hertz: 1_174 },
  { from: 0.64, to: 0.94, hertz: 880 },
];
const LOUDNESS = 0.6;

let context: AudioContext | undefined;
let sound: AudioBuffer | undefined;
let ringing: AudioBufferSourceNode | undefined;
const listeners = new Set<() => void>();
const changed = () => {
  for (const listener of listeners) listener();
};

function open(): AudioContext {
  if (context) return context;
  context = new AudioContext();
  context.addEventListener('statechange', changed);
  const { sampleRate } = context;
  sound = context.createBuffer(1, SECONDS * sampleRate, sampleRate);
  const samples = sound.getChannelData(0);
  for (const { from, to, hertz } of TONES) {
    for (let at = Math.floor(from * sampleRate); at < to * sampleRate; at += 1) {
      const passed = at / sampleRate - from;
      // It grows and fades within a moment, or every tone would begin with a crack.
      const edge = Math.min(1, passed / 0.01, (to - from - passed) / 0.03);
      const wave = Math.sin(2 * Math.PI * hertz * passed) + 0.35 * Math.sin(4 * Math.PI * hertz * passed);
      samples[at] = LOUDNESS * Math.max(0, edge) * (wave / 1.35);
    }
  }
  return context;
}

function play(loop: boolean): AudioBufferSourceNode | undefined {
  const audio = open();
  if (!sound) return undefined;
  const source = audio.createBufferSource();
  source.buffer = sound;
  source.loop = loop;
  source.connect(audio.destination);
  source.start();
  return source;
}

/** A browser plays nothing before somebody has pressed something on the page. */
export async function allowSound(): Promise<void> {
  await open()
    .resume()
    .catch(() => {});
}
const isAllowed = () => context?.state === 'running';

/** Once, for whoever tries it. */
export function ringOnce(): void {
  if (!isAllowed() || ringing) return;
  const source = play(false);
  source?.addEventListener('ended', () => source.disconnect());
}
export function ring(shouldRing: boolean): void {
  if (shouldRing && !ringing) ringing = play(true);
  else if (!shouldRing && ringing) {
    ringing.stop();
    ringing.disconnect();
    ringing = undefined;
  }
}

/** Whether this page can be heard. */
export const useSound = (): boolean =>
  useSyncExternalStore((listener) => {
    open();
    listeners.add(listener);
    return () => listeners.delete(listener);
  }, isAllowed);
