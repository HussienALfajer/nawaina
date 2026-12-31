// What two phones tell each other to connect. It is never passed on as it came: this file reads what it understands and
// writes it anew, so neither an address of a phone nor anything that nobody has thought of reaches the other one (AC-2).
import { isIP } from 'node:net';

/** Packets of 40 ms: with 60 the voice came a second later on a weak network, and 20 broke down (S-025). */
const PACKET_MS = 40;
/** Speech is clear with it, and both directions with everything around them fit into 64 kbit/s. */
const BITS_PER_SECOND = 16_000;
const EXTENSIONS = [
  'urn:ietf:params:rtp-hdrext:ssrc-audio-level',
  'http://www.ietf.org/id/draft-holmer-rmcat-transport-wide-cc-extensions-01',
  'urn:ietf:params:rtp-hdrext:sdes:mid',
];

/** What describes one phone's side of the sound, or null when something it needs is missing or strange. */
export function describe(text: string): string | null {
  const lines = text.split(/\r?\n/);
  const find = (pattern: RegExp) => {
    for (const line of lines) {
      const found = pattern.exec(line)?.[1];
      if (found !== undefined) return found;
    }
    return null;
  };
  const sound = find(/^m=audio \d{1,5} UDP\/TLS\/RTP\/SAVPF (\d{1,3}(?: \d{1,3})*) ?$/);
  const opus = find(/^a=rtpmap:(\d{1,3}) opus\/48000\/2$/i);
  const user = find(/^a=ice-ufrag:([A-Za-z0-9+/]{4,32})$/);
  const password = find(/^a=ice-pwd:([A-Za-z0-9+/]{22,64})$/);
  const fingerprint = find(/^a=fingerprint:sha-256 ((?:[0-9A-Fa-f]{2}:){31}[0-9A-Fa-f]{2})$/i);
  const setup = find(/^a=setup:(actpass|active|passive)$/);
  const mid = find(/^a=mid:(\d{1,3})$/);
  const direction = find(/^a=(sendrecv|sendonly|recvonly|inactive)$/) ?? 'sendrecv';
  if (!(sound && opus && user && password && fingerprint && setup && mid)) return null;
  if (!sound.split(' ').includes(opus)) return null;
  const extensions = lines.flatMap((line) => {
    const [, number, name = ''] = /^a=extmap:(\d{1,2}) (\S+)$/.exec(line) ?? [];
    return number && EXTENSIONS.includes(name) ? [`a=extmap:${number} ${name}`] : [];
  });
  const isFollowed = lines.includes(`a=rtcp-fb:${opus} transport-cc`);
  return [
    ...['v=0', 'o=- 1 2 IN IP4 0.0.0.0', 's=-', 't=0 0', `a=group:BUNDLE ${mid}`],
    ...[`m=audio 9 UDP/TLS/RTP/SAVPF ${opus}`, 'c=IN IP4 0.0.0.0', 'a=rtcp:9 IN IP4 0.0.0.0'],
    ...[`a=ice-ufrag:${user}`, `a=ice-pwd:${password}`, 'a=ice-options:trickle'],
    ...[`a=fingerprint:sha-256 ${fingerprint.toUpperCase()}`, `a=setup:${setup}`, `a=mid:${mid}`],
    ...[...extensions, `a=${direction}`, 'a=rtcp-mux', `a=rtpmap:${opus} opus/48000/2`],
    ...(isFollowed ? [`a=rtcp-fb:${opus} transport-cc`] : []),
    `a=fmtp:${opus} minptime=${PACKET_MS};useinbandfec=1;maxaveragebitrate=${BITS_PER_SECOND};stereo=0;sprop-stereo=0;usedtx=0`,
    ...[`a=ptime:${PACKET_MS}`, `a=maxptime:${PACKET_MS}`],
  ]
    .map((line) => `${line}\r\n`)
    .join('');
}

const CANDIDATE =
  /^(?:a=)?candidate:\S{1,64} [12] (udp|tcp) (\d{1,10}) ([0-9A-Fa-f.:]{2,45}) (\d{1,5}) typ (host|srflx|prflx|relay)(?: .*)?$/i;

/**
 * One way to reach a phone. Only the address that the relay gave it is told to the other one. `null` is one of its own
 * addresses, which stays here, and `undefined` something that is no way at all.
 */
export function wayIn(text: string): string | null | undefined {
  const [, protocol = '', priority, address = '', port, type = ''] = CANDIDATE.exec(text) ?? [];
  if (!isIP(address)) return undefined;
  if (type.toLowerCase() !== 'relay') return null;
  return `candidate:1 1 ${protocol.toLowerCase()} ${priority} ${address} ${port} typ relay raddr 0.0.0.0 rport 0 generation 0`;
}
