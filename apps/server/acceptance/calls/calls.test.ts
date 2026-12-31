// S-025, AC-2, AC-5 to AC-7, AC-10 and AC-11: what the server does about a call. Sentences 13, 15 and 16 of what the
// owner approved. That two phones hear each other is proved in voice.test.ts.
import { createHmac, randomUUID } from 'node:crypto';
import {
  type Call,
  call,
  callSeen,
  end,
  howItEnded,
  letCallAge,
  openApp,
  openCalls,
  type RideWithCall,
  rideSeen,
  signal,
  step,
  talk,
} from '@nawaina/test-environment/calls';
import { ask } from '@nawaina/test-environment/phones';
import {
  accept,
  act,
  type Captain,
  type Customer,
  cancel,
  clearStreets,
  good,
  HERE,
  newCaptain,
  newCustomer,
  rideIn,
  ring,
  sleep,
  THERE,
  until,
  works,
} from '@nawaina/test-environment/rides';
import { readChat } from '@nawaina/test-environment/writing';
import { afterAll, beforeAll, beforeEach, expect, test } from 'vitest';
import { type Rides, startRides } from '../rides/world.ts';

let world: Rides;
let khaled: Customer;
let ahmad: Captain;
let rideId: string;
beforeAll(async () => {
  world = await startRides({ calls: true });
  await openCalls(world.nawaina);
});
beforeEach(async () => {
  const { nawaina } = world;
  await clearStreets(nawaina);
  [khaled, ahmad] = await Promise.all([newCustomer(nawaina), newCaptain(nawaina)]);
  ({ id: rideId } = await rideIn(nawaina, 'accepted', { customer: khaled, captain: ahmad }));
});
afterAll(() => world?.close());

const rowsOf = (callId: string) =>
  world.nawaina.query<Record<string, unknown>>('select * from calls where id = $1', [callId]);
/** What Chromium and both phones write when they want to connect, with invented addresses in every place it has. */
const [PUBLIC, HOME, SIX] = ['203.0.113.77', '192.168.43.21', '2001:db8:1:2:3:4:5:6'];
const offerFrom = (more = '') =>
  [
    ...['v=0', `o=- 4611731400430051336 2 IN IP4 ${HOME}`, 's=-', 't=0 0', 'a=group:BUNDLE 0'],
    ...['a=extmap-allow-mixed', 'a=msid-semantic: WMS phone-of-khaled'],
    'm=audio 51234 UDP/TLS/RTP/SAVPF 111 63 9 0 8 13 110 126',
    ...[`c=IN IP4 ${PUBLIC}`, `a=rtcp:9 IN IP4 ${PUBLIC}`],
    `a=candidate:1 1 udp 2122260223 ${HOME} 51234 typ host generation 0 network-id 1`,
    `a=candidate:2 1 udp 1686052607 ${PUBLIC} 51234 typ srflx raddr ${HOME} rport 51234 generation 0`,
    `a=candidate:3 1 udp 41885439 172.17.0.9 50111 typ relay raddr ${PUBLIC} rport 51234 generation 0`,
    ...['a=ice-ufrag:Zx9K', 'a=ice-pwd:0123456789abcdefghijklmn', 'a=ice-options:trickle'],
    `a=fingerprint:sha-256 ${Array.from({ length: 32 }, () => 'AB').join(':')}`,
    ...['a=setup:actpass', 'a=mid:0', 'a=sendrecv', 'a=msid:phone-of-khaled 1f', 'a=rtcp-mux'],
    ...['a=rtpmap:111 opus/48000/2', 'a=rtcp-fb:111 transport-cc', 'a=fmtp:111 minptime=10;useinbandfec=1'],
    ...['a=rtpmap:63 red/48000/2', 'a=fmtp:63 111/111', 'a=rtpmap:9 G722/8000', 'a=rtpmap:0 PCMU/8000'],
    ...['a=ssrc:1234 cname:phone-of-khaled', more],
  ]
    .filter(Boolean)
    .map((line) => `${line}\r\n`)
    .join('');
const answerFrom = () => offerFrom().replace('actpass', 'active');

test('AC-5 the other phone rings within a second, and both know who calls', async () => {
  const { nawaina } = world;
  const app = await openApp(nawaina, ahmad);
  try {
    const made = good(await call(nawaina, khaled, rideId)) as Call;
    expect(made).toMatchObject({ isMine: true, answeredAt: null, endedAt: null, how: null });
    const rings = await until('the ringing', async () =>
      app.messages
        .map(({ data }) => (data.ride as RideWithCall | null)?.call)
        .find((its) => its && !its.isMine),
    );
    expect(rings).toMatchObject({ id: made.id, isMine: false, endedAt: null });
    expect(Date.parse(made.ringsUntil) - Date.parse(made.startedAt)).toBe(45_000);
    // Longer than a phone without an app would be waited for.
    await sleep(3_500);
    expect(await callSeen(nawaina, khaled, rideId)).toMatchObject({
      rangAt: expect.any(String),
      endedAt: null,
    });
    good(await step(nawaina, ahmad, made.id, 'answer'));
    for (const phone of [khaled, ahmad]) {
      expect(await callSeen(nawaina, phone, rideId)).toMatchObject({ answeredAt: expect.any(String) });
    }
  } finally {
    await app.close();
  }
});

test('AC-5 a phone without an open app: the caller knows it within 3 seconds, and the other one reads who called', async () => {
  const { nawaina } = world;
  const app = await openApp(nawaina, khaled);
  try {
    const began = Date.now();
    const { id } = good(await call(nawaina, khaled, rideId)) as Call;
    await until('that nobody was reached', async () =>
      app.messages.some(({ data }) => (data.ride as RideWithCall | null)?.call?.how === 'not_reachable'),
    );
    expect(Date.now() - began).toBeLessThan(3_000);
    // It rings no more, whatever comes late.
    expect((await step(nawaina, ahmad, id, 'rings')).status).toBe(409);
    expect((await step(nawaina, ahmad, id, 'answer')).status).toBe(409);
    expect(await callSeen(nawaina, ahmad, rideId)).toMatchObject({ isMine: false, how: 'not_reachable' });
  } finally {
    await app.close();
  }
});

test('AC-5 a refused call reads like one that nobody answered', async () => {
  const { nawaina } = world;
  const { id } = good(await call(nawaina, khaled, rideId)) as Call;
  good(await step(nawaina, ahmad, id, 'rings'));
  good(await step(nawaina, ahmad, id, 'refuse'));
  expect(await howItEnded(nawaina, khaled, rideId)).toBe('no_answer');
  expect(JSON.stringify(await rideSeen(nawaina, khaled, rideId))).not.toContain('refused');
  // No missed call for whoever has just refused it.
  expect(await callSeen(nawaina, ahmad, rideId)).toMatchObject({ how: 'refused' });
});

test('AC-5 the ringing ends after 45 seconds, also when the server was away in between', async () => {
  const { nawaina } = world;
  const { id } = good(await call(nawaina, khaled, rideId)) as Call;
  good(await step(nawaina, ahmad, id, 'rings'));
  await letCallAge(nawaina, id, 41);
  await sleep(1_500);
  expect(await callSeen(nawaina, khaled, rideId)).toMatchObject({ endedAt: null });
  expect(await howItEnded(nawaina, khaled, rideId, 6_000)).toBe('no_answer');
  expect(await callSeen(nawaina, ahmad, rideId)).toMatchObject({ isMine: false, how: 'no_answer' });

  const again = good(await call(nawaina, khaled, rideId)) as Call;
  good(await step(nawaina, ahmad, again.id, 'rings'));
  await nawaina.stopServer();
  await letCallAge(nawaina, again.id, 50);
  await nawaina.startServer({ development: true, codes: 'terminal' });
  expect(await howItEnded(nawaina, khaled, rideId)).toBe('no_answer');
});

test('AC-5 a caller who gives up leaves a missed call', async () => {
  const { nawaina } = world;
  const { id } = good(await call(nawaina, khaled, rideId)) as Call;
  good(await step(nawaina, ahmad, id, 'rings'));
  good(await end(nawaina, khaled, id));
  expect(await callSeen(nawaina, ahmad, rideId)).toMatchObject({ isMine: false, how: 'withdrawn' });
  expect((await step(nawaina, ahmad, id, 'answer')).status).toBe(409);
});

test('AC-6 both press at the same moment, many times: always one call, and the other phone has it', async () => {
  const { nawaina } = world;
  for (let round = 0; round < 12; round += 1) {
    const answers = await Promise.all([call(nawaina, khaled, rideId), call(nawaina, ahmad, rideId)]);
    expect(answers.map(({ status }) => status).toSorted()).toEqual([201, 409]);
    const [won, lost] = answers[0]?.status === 201 ? [khaled, ahmad] : [ahmad, khaled];
    expect(answers.find(({ status }) => status === 409)?.body.code).toBe('call_running');
    const [its, other] = [await callSeen(nawaina, won, rideId), await callSeen(nawaina, lost, rideId)];
    expect([its?.isMine, other?.isMine]).toEqual([true, false]);
    expect(other?.id).toBe(its?.id);
    good(await end(nawaina, won, its?.id));
  }
  expect(await nawaina.query('select id from calls where ended_at is null')).toHaveLength(0);
});

test('AC-6 the same press five times is one call, and a second one while it is on is refused', async () => {
  const { nawaina } = world;
  const key = randomUUID();
  const answers = await Promise.all([1, 2, 3, 4, 5].map(() => call(nawaina, khaled, rideId, { key })));
  expect(new Set(answers.map((answer) => good(answer).id)).size).toBe(1);
  expect(await call(nawaina, khaled, rideId)).toMatchObject({ status: 409, body: { code: 'call_running' } });
  expect(await nawaina.query('select id from calls where ride_id = $1', [rideId])).toHaveLength(1);
});

test('AC-6 a third person neither calls nor touches a call, and learns nothing about it', async () => {
  const { nawaina } = world;
  const { id: conversationId } = await readChat(nawaina, khaled, rideId);
  const { id } = good(await call(nawaina, khaled, rideId)) as Call;
  const strangers = await Promise.all([newCustomer(nawaina), newCaptain(nawaina)]);
  for (const stranger of [...strangers, { token: 'nobody' }]) {
    const { token } = stranger;
    const made = await ask(nawaina, 'POST', `rides/${rideId}/calls`, { token, body: { conversationId } });
    expect(made).toMatchObject({ status: 404, body: { code: 'not_found' } });
    const steps = await Promise.all([
      ...(['rings', 'answer', 'refuse'] as const).map((what) => step(nawaina, stranger, id, what)),
      end(nawaina, stranger, id),
      signal(nawaina, stranger, id, { kind: 'offer', text: offerFrom() }),
    ]);
    const nothing = await step(nawaina, stranger, randomUUID(), 'answer');
    for (const { status, body } of steps) {
      expect([status, body.code, body.title]).toEqual([404, nothing.body.code, nothing.body.title]);
    }
  }
  expect(await callSeen(nawaina, khaled, rideId)).toMatchObject({ id, rangAt: null });
  // Each of the two only does what is theirs.
  expect((await step(nawaina, khaled, id, 'answer')).status).toBe(409);
  expect((await step(nawaina, khaled, id, 'refuse')).status).toBe(409);
});

test('AC-6 with the ride the call ends, and none begins any more', async () => {
  const { nawaina } = world;
  const conversationId = (await readChat(nawaina, khaled, rideId)).id;
  const id = await talk(nawaina, khaled, ahmad, rideId);
  good(await cancel(nawaina, khaled, rideId));
  expect(await rowsOf(id)).toMatchObject([{ how: 'ride_over' }]);
  for (const phone of [khaled, ahmad]) {
    expect(await call(nawaina, phone, rideId, { conversationId })).toMatchObject({
      status: 409,
      body: { code: 'chat_closed' },
    });
    expect((await rideSeen(nawaina, phone, rideId)).canCall ?? false).toBe(false);
  }
});

test('AC-6 a new captain of the ride gets no call that was meant for the one before', async () => {
  const { nawaina } = world;
  const conversationId = (await readChat(nawaina, khaled, rideId)).id;
  const id = await talk(nawaina, ahmad, khaled, rideId);
  good(await act(nawaina, ahmad, rideId, 'withdraw'));
  expect(await rowsOf(id)).toMatchObject([{ how: 'ride_over' }]);
  expect(await call(nawaina, khaled, rideId, { conversationId })).toMatchObject({ status: 409 });
});

test('AC-6 a captain who left the ride learns nothing of the calls of the next one, whatever they send again', async () => {
  const { nawaina } = world;
  const key = randomUUID();
  const { id: conversationId } = await readChat(nawaina, ahmad, rideId);
  const press = () =>
    ask(nawaina, 'POST', `rides/${rideId}/calls`, { token: ahmad.token, body: { conversationId }, key });
  good(await press());
  good(await act(nawaina, ahmad, rideId, 'withdraw'));
  const next = await newCaptain(nawaina);
  await works(nawaina, next, HERE);
  good(await accept(nawaina, next, (await ring(nawaina, next)).id));
  const { id } = good(await call(nawaina, khaled, rideId)) as Call;
  const again = await press();
  expect(again.status).toBe(404);
  expect(JSON.stringify(again.body)).not.toContain(id);
});

test('calls and cancellations at the same moment, many times: nobody waits for the other, and none fails', async () => {
  const { nawaina } = world;
  for (let round = 0; round < 12; round += 1) {
    const [customer, captain] = await Promise.all([newCustomer(nawaina), newCaptain(nawaina)]);
    const { id } = await rideIn(nawaina, 'accepted', { customer, captain });
    const { id: conversationId } = await readChat(nawaina, captain, id);
    const [rung, left] = await Promise.all([
      call(nawaina, captain, id, { conversationId }),
      cancel(nawaina, customer, id),
    ]);
    good(left);
    expect([201, 409]).toContain(rung.status);
  }
});

test('AC-7 what is kept is who, when, how long and how it ended, and the set-up is gone', async () => {
  const { nawaina } = world;
  const id = await talk(nawaina, khaled, ahmad, rideId);
  good(await signal(nawaina, khaled, id, { kind: 'offer', text: offerFrom() }));
  good(await signal(nawaina, ahmad, id, { kind: 'answer', text: answerFrom() }));
  expect(await nawaina.query('select 1 from call_signals where call_id = $1', [id])).toHaveLength(2);
  await letCallAge(nawaina, id, 65);
  good(await end(nawaina, ahmad, id));
  const [kept] = await rowsOf(id);
  expect(kept).toMatchObject({ ride_id: rideId, caller: 'customer', how: 'done' });
  const seconds = (Number(kept?.ended_at) - Number(kept?.answered_at)) / 1_000;
  expect(seconds).toBeGreaterThan(64);
  expect(seconds).toBeLessThan(75);
  expect(await nawaina.query('select 1 from call_signals')).toHaveLength(0);
  // Nothing of the way in which they connected, in any table: the passwords, the messages, the addresses.
  const tables = await nawaina.query<{ name: string }>(
    `select tablename as name from pg_tables where schemaname = 'public' and tablename <> 'spatial_ref_sys'`,
  );
  for (const { name } of tables) {
    const found = await nawaina.query(
      `select 1 from "${name}" t where to_jsonb(t)::text ~ '(ice-pwd|fingerprint:sha|typ relay|${PUBLIC}|${HOME})'`,
    );
    expect(found, name).toHaveLength(0);
  }
  // Both read the same, without the way to connect.
  for (const phone of [khaled, ahmad]) {
    expect(await callSeen(nawaina, phone, rideId)).toMatchObject({ how: 'done', relay: null, signals: [] });
  }
});

test('AC-7 an ended call never changes, whoever works on the database', async () => {
  const { nawaina } = world;
  const id = await talk(nawaina, khaled, ahmad, rideId);
  good(await end(nawaina, khaled, id, 'lost'));
  // The other phone lost it as well and says so later. The first word counts.
  good(await end(nawaina, ahmad, id, 'phone_call'));
  expect(await rowsOf(id)).toMatchObject([{ how: 'lost' }]);
  for (const change of [`how = 'done'`, 'ended_at = null', 'answered_at = now()', `caller = 'captain'`]) {
    await expect(nawaina.query(`update calls set ${change} where id = '${id}'`)).rejects.toThrow();
  }
  await expect(nawaina.query(`delete from calls where id = '${id}'`)).rejects.toThrow();
  expect((await signal(nawaina, khaled, id, { kind: 'offer', text: offerFrom() })).status).toBe(409);
});

test('AC-2 no message to either phone holds an address or a number of the other', async () => {
  const { nawaina } = world;
  const apps = await Promise.all([openApp(nawaina, khaled), openApp(nawaina, ahmad)]);
  try {
    const { id } = good(await call(nawaina, khaled, rideId)) as Call;
    good(await signal(nawaina, khaled, id, { kind: 'offer', text: offerFrom() }));
    const relayed = '172.17.0.9';
    for (const line of [
      `candidate:9 1 udp 41885439 ${relayed} 50112 typ relay raddr ${PUBLIC} rport 51234 generation 0 ufrag Zx9K network-id 1`,
      `candidate:7 1 udp 2122260223 ${HOME} 51234 typ host generation 0 ufrag Zx9K`,
      `candidate:8 1 udp 1686052607 ${PUBLIC} 51234 typ srflx raddr ${HOME} rport 51234 generation 0`,
      `candidate:6 1 udp 2122262783 ${SIX} 51234 typ host generation 0`,
    ]) {
      const { status } = await signal(nawaina, khaled, id, { kind: 'candidate', text: line });
      expect([204, 400]).toContain(status);
    }
    good(await step(nawaina, ahmad, id, 'answer'));
    good(await signal(nawaina, ahmad, id, { kind: 'answer', text: answerFrom() }));
    const got = await until('the answer', async () => {
      const its = await callSeen(nawaina, khaled, rideId);
      return its?.signals.length ? its : null;
    });
    // Only what the other one said.
    expect(got.signals.map(({ kind }) => kind)).toEqual(['answer']);
    const seen = await callSeen(nawaina, ahmad, rideId);
    expect(seen?.signals.map(({ kind }) => kind)).toEqual(['offer', 'candidate']);
    // What is left is enough to connect, and says how the sound is made.
    const [offer, candidate] = seen?.signals ?? [];
    expect(offer?.text).toContain('a=ice-ufrag:Zx9K');
    expect(offer?.text).toMatch(/a=fingerprint:sha-256 AB:AB/);
    expect(offer?.text).toMatch(/a=ptime:40\r\n/);
    expect(offer?.text).toMatch(
      /useinbandfec=1.*maxaveragebitrate=16000|maxaveragebitrate=16000.*useinbandfec=1/,
    );
    expect(offer?.text).not.toMatch(/PCMU|G722|phone-of-khaled/);
    expect(candidate?.text).toContain(`${relayed} 50112 typ relay`);

    await sleep(300);
    for (const phone of [khaled, ahmad]) {
      const mine = phone === khaled ? khaled : ahmad;
      const other = phone === khaled ? ahmad : khaled;
      const all = JSON.stringify([
        apps[phone === khaled ? 0 : 1]?.messages,
        await rideSeen(nawaina, mine, rideId),
      ]);
      for (const secret of [PUBLIC, HOME, SIX, '2001:db8', other.number.slice(1), other.number.slice(4)]) {
        expect(all, secret).not.toContain(secret);
      }
    }
  } finally {
    await Promise.all(apps.map((app) => app.close()));
  }
});

test('AC-2 a message with something in it that nobody knows does not reach the other phone', async () => {
  const { nawaina } = world;
  const { id } = good(await call(nawaina, khaled, rideId)) as Call;
  const strange = [
    offerFrom(`a=note:${PUBLIC}`),
    offerFrom(`a=x-address ${SIX}`),
    offerFrom().replace('a=ice-ufrag:Zx9K', `a=ice-ufrag:${PUBLIC}`),
    offerFrom().replace('a=mid:0', `a=mid:${PUBLIC}`),
    'v=0',
    `hello ${PUBLIC}`,
    'x'.repeat(50_000),
  ];
  for (const text of strange) await signal(nawaina, khaled, id, { kind: 'offer', text });
  await signal(nawaina, khaled, id, { kind: 'candidate', text: `candidate:${PUBLIC}` });
  await signal(nawaina, khaled, id, { kind: 'again', text: PUBLIC });
  const all = JSON.stringify(await callSeen(nawaina, ahmad, rideId));
  for (const secret of [PUBLIC, SIX, HOME]) expect(all).not.toContain(secret);
});

test('a line of digits without an end costs the server no time', async () => {
  const { nawaina } = world;
  const { id } = good(await call(nawaina, khaled, rideId)) as Call;
  const since = performance.now();
  for (const digits of ['1'.repeat(60), '1'.repeat(9_000), '11 '.repeat(3_000)]) {
    const text = `m=audio 9 UDP/TLS/RTP/SAVPF ${digits}x`;
    expect((await signal(nawaina, khaled, id, { kind: 'offer', text })).status).toBe(400);
  }
  expect(performance.now() - since).toBeLessThan(2_000);
});

test('AC-2 with a new offer the old set-up is gone, and a phone that asks again gets the present one', async () => {
  const { nawaina } = world;
  const id = await talk(nawaina, khaled, ahmad, rideId);
  good(await signal(nawaina, khaled, id, { round: 1, kind: 'offer', text: offerFrom() }));
  good(await signal(nawaina, ahmad, id, { round: 1, kind: 'answer', text: answerFrom() }));
  good(await signal(nawaina, ahmad, id, { round: 1, kind: 'again', text: '' }));
  const { signals } = (await callSeen(nawaina, khaled, rideId)) as Call;
  expect(signals.map(({ kind }) => kind)).toEqual(['answer', 'again']);
  good(await signal(nawaina, khaled, id, { round: 2, kind: 'offer', text: offerFrom() }));
  expect(((await callSeen(nawaina, khaled, rideId)) as Call).signals).toEqual([]);
  expect(((await callSeen(nawaina, ahmad, rideId)) as Call).signals).toMatchObject([
    { round: 2, kind: 'offer' },
  ]);
  // What was on its way for the round before does not disturb the new one.
  await signal(nawaina, ahmad, id, { round: 1, kind: 'answer', text: answerFrom() });
  expect(((await callSeen(nawaina, khaled, rideId)) as Call).signals).toEqual([]);
});

test('AC-10 the password of the relay belongs to one side of one call, and names its end after an hour', async () => {
  const { nawaina } = world;
  const made = good(await call(nawaina, khaled, rideId)) as Call;
  const seen = (await callSeen(nawaina, ahmad, rideId)) as Call;
  const passwords = [made.relay, seen.relay].map((relay) => {
    expect(relay?.urls.every((url) => url.startsWith('turn:'))).toBe(true);
    const until = Number(relay?.username.split(':')[0]) * 1_000;
    const hour = Date.parse(made.startedAt) + 3_600_000;
    expect(Math.abs(until - hour)).toBeLessThanOrEqual(1_000);
    // As coturn checks it: nothing of it is stored anywhere.
    const secret = nawaina.relay?.secret ?? '';
    expect(relay?.password).toBe(
      createHmac('sha1', secret)
        .update(relay?.username ?? '')
        .digest('base64'),
    );
    return relay?.password;
  });
  expect(passwords[0]).not.toBe(passwords[1]);
  // UDP stands before TCP: offered both at once a phone takes the slow one.
  expect(made.relay?.urls[0]).toMatch(/transport=udp$/);
  expect(made.relay?.urls[1]).toMatch(/transport=tcp$/);
  good(await end(nawaina, khaled, made.id));
  const next = good(await call(nawaina, khaled, rideId)) as Call;
  expect(next.relay?.password).not.toBe(made.relay?.password);
  expect(JSON.stringify([made, seen, next])).not.toContain(nawaina.relay?.secret);
  expect(nawaina.serverOutput()).not.toContain(made.relay?.password);
});

test('AC-10 no call lives longer than its password', async () => {
  const { nawaina } = world;
  const id = await talk(nawaina, khaled, ahmad, rideId);
  await letCallAge(nawaina, id, 3_601);
  expect(await howItEnded(nawaina, khaled, rideId)).toBe('done');
});

test('AC-11 switched off no phone is offered a call, and none begins', async () => {
  const { nawaina } = world;
  for (const phone of [khaled, ahmad]) expect((await rideSeen(nawaina, phone, rideId)).canCall).toBe(true);
  await openCalls(nawaina, false);
  try {
    for (const phone of [khaled, ahmad]) {
      expect((await rideSeen(nawaina, phone, rideId)).canCall).toBe(false);
      expect(await call(nawaina, phone, rideId)).toMatchObject({
        status: 409,
        body: { code: 'calls_closed' },
      });
    }
  } finally {
    await openCalls(nawaina);
  }
});

test('AC-11 it is off until somebody switches it on', async () => {
  const { nawaina } = world;
  const [first] = await nawaina.query<{ value: boolean }>(
    `select value from setting_changes where name = 'callsOpen' order by number limit 1`,
  );
  expect(first?.value).toBe(false);
});

test('a ride that ends well leaves its calls behind it', async () => {
  const { nawaina } = world;
  await clearStreets(nawaina);
  const ride = await rideIn(nawaina, 'in_progress', { customer: khaled, captain: ahmad });
  const id = await talk(nawaina, khaled, ahmad, ride.id);
  good(await act(nawaina, ahmad, ride.id, 'finish', { place: THERE, received: ride.price }));
  expect(await rowsOf(id)).toMatchObject([{ how: 'ride_over' }]);
});
