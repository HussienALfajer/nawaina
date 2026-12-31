// A network between a phone and the relay, as the trial of calls had it (docs/specs/M1.4-safety-and-trust.md): what
// comes to the phone is late, a part of it is lost, and there is room for little. It can be cut off altogether.
import { createSocket, type RemoteInfo, type Socket } from 'node:dgram';
import type { AddressInfo } from 'node:net';

export type Network = { late?: number; lost?: number; kbit?: number };
/** 300 ms, 8% lost, 64 kbit/s. */
export const WEAK: Network = { late: 300, lost: 0.08, kbit: 64 };

/** The same packets are lost in every run. */
function chance(seed: number): () => number {
  let state = seed;
  return () => {
    state = (state + 0x6d2b79f5) | 0;
    let mixed = Math.imul(state ^ (state >>> 15), 1 | state);
    mixed = (mixed + Math.imul(mixed ^ (mixed >>> 7), 61 | mixed)) ^ mixed;
    return ((mixed ^ (mixed >>> 14)) >>> 0) / 4_294_967_296;
  };
}

/** @returns the port of this computer behind which the relay is, over this network */
export async function startNetwork(
  relayPort: number,
  { late = 0, lost = 0, kbit = Number.POSITIVE_INFINITY }: Network = {},
  seed = 1,
) {
  const next = chance(seed);
  const outside = createSocket('udp4');
  const ways = new Map<string, Socket>();
  let isCut = false;
  let freeAt = 0;
  const toPhone = (packet: Buffer, phone: RemoteInfo) => {
    if (isCut || next() < lost) return;
    const now = performance.now();
    // One after the other, as over a line. What waits longer than two seconds is dropped, as in a real one.
    const begins = Math.max(now, freeAt);
    if (begins - now > 2_000) return;
    freeAt = begins + ((packet.length + 28) * 8) / kbit;
    setTimeout(
      () => {
        if (!isCut) outside.send(packet, phone.port, phone.address, () => {});
      },
      freeAt - now + late,
    );
  };
  outside.on('message', (packet, phone) => {
    if (isCut) return;
    const name = `${phone.address}:${phone.port}`;
    let way = ways.get(name);
    if (!way) {
      way = createSocket('udp4').on('message', (answer) => toPhone(answer, phone));
      way.on('error', () => {});
      ways.set(name, way);
    }
    way.send(packet, relayPort, '127.0.0.1', () => {});
  });
  outside.on('error', () => {});
  await new Promise<void>((done) => outside.bind(0, '127.0.0.1', done));
  return {
    port: (outside.address() as AddressInfo).port,
    cut(yes: boolean) {
      isCut = yes;
    },
    close() {
      isCut = true;
      outside.close();
      for (const way of ways.values()) way.close();
    },
  };
}
