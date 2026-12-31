// S-025: a browser that is a phone in a call. It connects as the apps do, with what the server gives it and nothing
// else, and sends a sound of its own in place of a voice.
import { createHash, createHmac, randomBytes } from 'node:crypto';
import { createSocket } from 'node:dgram';
import { type Browser, chromium, type Page } from '@playwright/test';
import type { TestEnvironment } from '../src/index.ts';
import { type Call, callSeen, openApp, type RideWithCall, signal } from './calls.ts';
import type { Captain, Customer } from './rides.ts';

export const openBrowser = (): Promise<Browser> =>
  chromium.launch({
    args: ['--allow-loopback-in-peer-connection', '--autoplay-policy=no-user-gesture-required'],
  });

export type Heard = {
  /** Of all the sound that was played, what had to be filled in because nothing came. */
  samples: number;
  filled: number;
  energy: number;
  packets: number;
  /** How the sound goes: `relay` is the only way that does not show an address. */
  local: string | undefined;
  remote: string | undefined;
  remoteAddress: string | undefined;
};

/** In the page. `tell` reaches the server. */
type InPage = {
  tell: (kind: string, text: string) => Promise<void>;
  peer: RTCPeerConnection;
  voice: MediaStreamTrack;
};

/** `port`: where this phone finds the relay, when there is another network in between. */
export async function openPhone(
  nawaina: TestEnvironment,
  browser: Browser,
  person: Customer | Captain,
  rideId: string,
  { tone, port }: { tone: number; port?: number },
) {
  const app = await openApp(nawaina, person);
  const page: Page = await (await browser.newContext()).newPage();
  let callId = '';
  let isOver = false;
  await page.exposeFunction('tell', async (kind: 'offer' | 'answer' | 'candidate', text: string) => {
    if (!isOver) await signal(nawaina, person, callId, { kind, text });
  });

  /** What the other phone says, in the order of the server. */
  const follow = async () => {
    let done = 0;
    for (let read = 0; !isOver; await new Promise((wait) => setTimeout(wait, 20))) {
      for (; read < app.messages.length; read += 1) {
        const its = (app.messages[read]?.data.ride as RideWithCall | null)?.call;
        if (its?.id !== callId) continue;
        for (const { number, kind, text } of its.signals) {
          if (number <= done) continue;
          done = number;
          await page.evaluate(
            async ({ kind, text }) => {
              const { peer, tell } = window as unknown as InPage;
              if (kind === 'candidate') {
                await peer.addIceCandidate({ candidate: text, sdpMid: '0', sdpMLineIndex: 0 });
                return;
              }
              await peer.setRemoteDescription({ type: kind as 'offer' | 'answer', sdp: text });
              if (kind !== 'offer') return;
              for (const one of peer.getTransceivers()) one.direction = 'sendrecv';
              const answer = await peer.createAnswer();
              await peer.setLocalDescription(answer);
              await tell('answer', answer.sdp ?? '');
            },
            { kind, text },
          );
        }
      }
    }
  };
  let following: Promise<void> | undefined;

  return {
    page,
    /** The connection is made while it rings, and nothing of the voice goes over it before `speak`. */
    async connect(call: Call) {
      callId = call.id;
      const { relay } = call;
      if (!relay) throw new Error('the server gave this phone no relay');
      const [udp = ''] = relay.urls;
      const url = port ? udp.replace(/:\d+\?/, `:${port}?`) : udp;
      await page.evaluate(
        async ({ url, username, password, tone, isMine }) => {
          const here = window as unknown as InPage;
          const peer = new RTCPeerConnection({
            iceServers: [{ urls: url, username, credential: password }],
            iceTransportPolicy: 'relay',
          });
          here.peer = peer;
          peer.onicecandidate = ({ candidate }) => {
            if (candidate?.candidate) void here.tell('candidate', candidate.candidate);
          };
          peer.ontrack = ({ track }) => {
            const loud = new Audio();
            loud.srcObject = new MediaStream([track]);
            void loud.play();
          };
          const sound = new AudioContext();
          const source = sound.createOscillator();
          source.frequency.value = tone;
          const out = sound.createMediaStreamDestination();
          source.connect(out);
          source.start();
          here.voice = out.stream.getAudioTracks()[0] as MediaStreamTrack;
          if (!isMine) return;
          peer.addTransceiver('audio', { direction: 'sendrecv' });
          const offer = await peer.createOffer();
          await peer.setLocalDescription(offer);
          await here.tell('offer', offer.sdp ?? '');
        },
        { url, ...relay, tone, isMine: call.isMine },
      );
      following = follow();
    },
    speak: () =>
      page.evaluate(async () => {
        const { peer, voice } = window as unknown as InPage;
        await peer.getTransceivers()[0]?.sender.replaceTrack(voice);
      }),
    isConnected: () =>
      page.evaluate(() => (window as unknown as InPage).peer.connectionState === 'connected'),
    heard: (): Promise<Heard> =>
      page.evaluate(async () => {
        const all = new Map<string, Record<string, unknown>>();
        for (const one of (await (window as unknown as InPage).peer.getStats()).values())
          all.set(one.id, one);
        const of = (type: string) => [...all.values()].find((one) => one.type === type) ?? {};
        const pair = all.get(String(of('transport').selectedCandidatePairId)) ?? {};
        const [local, remote] = [pair.localCandidateId, pair.remoteCandidateId].map((id) =>
          all.get(String(id)),
        );
        const sound = of('inbound-rtp');
        const number = (value: unknown) => Number(value ?? 0);
        return {
          samples: number(sound.totalSamplesReceived),
          // Silence that is filled in while nobody speaks is nothing that somebody misses.
          filled: number(sound.concealedSamples) - number(sound.silentConcealedSamples),
          energy: number(sound.totalAudioEnergy),
          packets: number(sound.packetsReceived),
          local: local?.candidateType as string | undefined,
          remote: remote?.candidateType as string | undefined,
          remoteAddress: (remote?.address ?? remote?.ip) as string | undefined,
        };
      }),
    seen: () => callSeen(nawaina, person, rideId),
    messages: app.messages,
    async close() {
      isOver = true;
      await following?.catch(() => {});
      await app.close();
      await page.context().close();
    },
  };
}

/** How much of the sound between two moments was filled in, in percent. */
export const filledIn = (from: Heard, to: Heard) =>
  (100 * (to.filled - from.filled)) / Math.max(1, to.samples - from.samples);

// A stranger at the relay ----------------------------------------------------------------------------------

const MAGIC = 0x2112a442;
const attribute = (type: number, value: Buffer) => {
  const head = Buffer.alloc(4);
  head.writeUInt16BE(type);
  head.writeUInt16BE(value.length, 2);
  return Buffer.concat([head, value, Buffer.alloc((4 - (value.length % 4)) % 4)]);
};
function message(type: number, attributes: Buffer[], key?: Buffer): Buffer {
  const id = randomBytes(12);
  let body = Buffer.concat(attributes);
  const head = (length: number) => {
    const start = Buffer.alloc(8);
    start.writeUInt16BE(type);
    start.writeUInt16BE(length, 2);
    start.writeUInt32BE(MAGIC, 4);
    return Buffer.concat([start, id]);
  };
  if (key) {
    const sum = createHmac('sha1', key).update(Buffer.concat([head(body.length + 24), body]));
    body = Buffer.concat([body, attribute(0x0008, sum.digest())]);
  }
  return Buffer.concat([head(body.length), body]);
}
function read(packet: Buffer) {
  const attributes = new Map<number, Buffer>();
  for (let place = 20; place + 4 <= packet.length; ) {
    const length = packet.readUInt16BE(place + 2);
    attributes.set(packet.readUInt16BE(place), packet.subarray(place + 4, place + 4 + length));
    place += 4 + length + ((4 - (length % 4)) % 4);
  }
  const error = attributes.get(0x0009);
  return { attributes, says: error ? (error[2] ?? 0) * 100 + (error[3] ?? 0) : 200 };
}
const peerAt = (address: string) => {
  const value = Buffer.alloc(8);
  value[1] = 1;
  value.writeUInt16BE(80 ^ (MAGIC >>> 16), 2);
  const number = address.split('.').reduce((sum, part) => sum * 256 + Number(part), 0);
  value.writeUInt32BE((number ^ MAGIC) >>> 0, 4);
  return attribute(0x0012, value);
};

/**
 * Asks the relay as somebody would who took the password out of an app: may I in, and may I send to these addresses?
 * The answers are those of HTTP: 200, 401 and 403.
 */
export async function askRelay(
  port: number,
  { username, password }: { username: string; password: string },
  addresses: string[] = [],
): Promise<{ enters: number; own: string; reaches: Record<string, number> }> {
  const socket = createSocket('udp4').setMaxListeners(50);
  const send = async (packet: Buffer) => {
    for (let attempt = 0; attempt < 5; attempt += 1) {
      const answer = await new Promise<Buffer | undefined>((done) => {
        const hears = (got: Buffer) => {
          if (got.subarray(8, 20).equals(packet.subarray(8, 20))) end(got);
        };
        const timer = setTimeout(() => end(undefined), 1_000);
        const end = (got: Buffer | undefined) => {
          clearTimeout(timer);
          socket.off('message', hears);
          done(got);
        };
        socket.on('message', hears).send(packet, port, '127.0.0.1');
      });
      if (answer) return read(answer);
    }
    throw new Error('the relay does not answer');
  };
  try {
    const udp = attribute(0x0019, Buffer.from([17, 0, 0, 0]));
    const first = await send(message(0x0003, [udp]));
    const [realm, nonce] = [first.attributes.get(0x0014), first.attributes.get(0x0015)];
    if (!realm || !nonce) throw new Error('the relay asked for no password');
    const key = createHash('md5').update(`${username}:${realm}:${password}`).digest();
    const who = [
      attribute(0x0006, Buffer.from(username)),
      attribute(0x0014, realm),
      attribute(0x0015, nonce),
    ];
    const made = await send(message(0x0003, [udp, ...who], key));
    const place = made.attributes.get(0x0016);
    const own = place
      ? [...Buffer.from(place.subarray(4, 8))]
          .map((byte, at) => byte ^ ((MAGIC >>> (24 - 8 * at)) & 255))
          .join('.')
      : '';
    const reaches: Record<string, number> = {};
    for (const address of made.says === 200 ? [own, ...addresses] : []) {
      reaches[address] = (await send(message(0x0008, [peerAt(address), ...who], key))).says;
    }
    return { enters: made.says, own, reaches };
  } finally {
    socket.close();
  }
}
