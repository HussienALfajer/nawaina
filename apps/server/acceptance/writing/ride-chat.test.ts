// S-024, AC-1 to AC-4 and AC-6 to AC-8: what customer and captain write to each other. Sentences 10 to 12 of what the
// owner approved.
import { randomUUID } from 'node:crypto';
import { ask } from '@nawaina/test-environment/phones';
import {
  accept,
  act,
  around,
  type Captain,
  type Customer,
  cancel,
  clearStreets,
  good,
  HERE,
  type Json,
  listen,
  newCaptain,
  newCustomer,
  offerOf,
  rideIn,
  rideOf,
  sleep,
  THERE,
  until,
  workOf,
  works,
} from '@nawaina/test-environment/rides';
import { openPanel, panel, panelSays, press, quiet } from '@nawaina/test-environment/safety';
import { openAccount, type Staff, send } from '@nawaina/test-environment/staff';
import {
  type Chat,
  chatOf,
  letChatAge,
  markRead,
  readChat,
  wordsIn,
  write,
} from '@nawaina/test-environment/writing';
import { afterAll, beforeAll, beforeEach, expect, test } from 'vitest';
import { type Rides, startRides } from '../rides/world.ts';

let world: Rides;
let customer: Customer;
let captain: Captain;
let other: Captain;
let support: Staff;
let accountant: Staff;
beforeAll(async () => {
  world = await startRides();
  const { nawaina } = world;
  [customer, captain, other] = await Promise.all([
    newCustomer(nawaina),
    newCaptain(nawaina),
    newCaptain(nawaina, { name: 'سامر المجرّب' }),
  ]);
  support = await openAccount(nawaina, 'support', 'ريم المجرّبة');
  accountant = await openAccount(nawaina, 'accountant', 'ماهر المجرّب');
});
beforeEach(async () => {
  await clearStreets(world.nawaina);
  await quiet(world.nawaina);
});
afterAll(() => world?.close());

const lines = async (action: string) =>
  world.nawaina.query<{ staff_id: string; subject: string; new: Json }>(
    'select staff_id, subject, new from audit_log where action = $1 order by id',
    [action],
  );

test('AC-1 a message that is sent five times, also at once, arrives once', async () => {
  const { nawaina } = world;
  const { id } = await rideIn(nawaina, 'accepted', { customer, captain });
  const { id: conversationId } = await readChat(nawaina, customer, id);
  const key = randomUUID();
  const send = () => write(nawaina, customer, id, 'أنا قادم', { key, conversationId });
  const answers = [good(await send()), ...(await Promise.all([send(), send(), send(), send()])).map(good)];
  for (const answer of answers) expect(answer).toEqual(answers[0]);
  for (const [phone, isMine] of [
    [customer, true],
    [captain, false],
  ] as const) {
    const { messages } = await readChat(nawaina, phone, id);
    expect(messages).toMatchObject([{ text: 'أنا قادم', isMine }]);
  }
  // Another text with the same key is no repeat.
  expect(await write(nawaina, customer, id, 'انتظرني', { key, conversationId })).toMatchObject({
    status: 409,
    body: { code: 'idempotency_key_reused' },
  });
});

test('AC-1 and AC-7 many write at once: the order is one, without a gap, whoever reads and from wherever', async () => {
  const { nawaina } = world;
  const { id } = await rideIn(nawaina, 'accepted', { customer, captain });
  const five = ['واحد', 'اثنان', 'ثلاثة', 'أربعة', 'خمسة'];
  const writeAll = async (phone: Customer | Captain, before: string) => {
    for (const text of five) good(await write(nawaina, phone, id, `${before} ${text}`));
  };
  await Promise.all([writeAll(customer, 'زبون'), writeAll(captain, 'كابتن')]);
  const whole = await readChat(nawaina, customer, id);
  expect(whole.messages.map(({ number }) => number)).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10]);
  for (const who of ['زبون', 'كابتن']) {
    expect(wordsIn(whole).filter((text) => text.startsWith(who))).toEqual(
      five.map((text) => `${who} ${text}`),
    );
  }
  // A phone that comes back asks for what it does not have.
  for (const after of [0, 4, 9, 10]) {
    expect(wordsIn(await readChat(nawaina, captain, id, after))).toEqual(wordsIn(whole).slice(after));
  }
});

test('AC-2 the end of a ride closes the conversation for both, and a late message is refused', async () => {
  const { nawaina } = world;
  const ends: Record<string, () => Promise<string>> = {
    'the end': async () => {
      const { id, price } = await rideIn(nawaina, 'in_progress', { customer, captain });
      good(await write(nawaina, customer, id, 'شكرًا'));
      good(await act(nawaina, captain, id, 'finish', { place: THERE, received: price }));
      return id;
    },
    'a cancellation': async () => {
      const { id } = await rideIn(nawaina, 'accepted', { customer, captain });
      good(await write(nawaina, customer, id, 'شكرًا'));
      good(await cancel(nawaina, customer, id));
      return id;
    },
  };
  for (const [name, end] of Object.entries(ends)) {
    const id = await end();
    for (const phone of [customer, captain]) {
      const chat = await readChat(nawaina, phone, id);
      expect(chat.isOpen, name).toBe(false);
      expect(wordsIn(chat), name).toEqual(['شكرًا']);
      expect(await write(nawaina, phone, id, 'هل من أحد؟'), name).toMatchObject({
        status: 409,
        body: { code: 'chat_closed' },
      });
    }
  }
});

test('AC-2 one that had arrived before the end is still answered the same after it', async () => {
  const { nawaina } = world;
  const { id } = await rideIn(nawaina, 'accepted', { customer, captain });
  const { id: conversationId } = await readChat(nawaina, customer, id);
  const key = randomUUID();
  const first = good(await write(nawaina, customer, id, 'أنا قادم', { key, conversationId }));
  good(await cancel(nawaina, customer, id));
  expect(good(await write(nawaina, customer, id, 'أنا قادم', { key, conversationId }))).toEqual(first);
});

test('AC-2 and AC-3 the next captain gets an empty conversation, and nothing that waited for the last one', async () => {
  const { nawaina } = world;
  const { id } = await rideIn(nawaina, 'accepted', { customer, captain });
  const before = await readChat(nawaina, customer, id);
  good(await write(nawaina, customer, id, 'أنا عند الباب الأزرق'));
  await works(nawaina, other, around(0));
  good(await act(nawaina, captain, id, 'withdraw'));
  // Closed for the one who left, while the ride looks for another car.
  expect((await readChat(nawaina, captain, id)).isOpen).toBe(false);
  expect((await write(nawaina, captain, id, 'عدت')).body.code).toBe('chat_closed');
  const offer = await until('an offer for the next one', () => offerOf(nawaina, other));
  good(await accept(nawaina, other, offer.id));

  const next = await readChat(nawaina, other, id);
  expect(next).toMatchObject({ isOpen: true, messages: [] });
  const mine = await readChat(nawaina, customer, id);
  expect(mine).toMatchObject({ id: next.id, isOpen: true, messages: [] });
  expect(mine.id).not.toBe(before.id);
  // Written without internet for the first captain, sent now.
  expect(await write(nawaina, customer, id, 'تأخرت عليّ', { conversationId: before.id })).toMatchObject({
    status: 409,
    body: { code: 'chat_closed' },
  });
  // And the first one can write into nothing of the second.
  expect((await write(nawaina, captain, id, 'أنا أيضًا', { conversationId: next.id })).status).toBe(404);
  expect((await readChat(nawaina, other, id)).messages).toEqual([]);
  // Whoever left still sees only their own.
  good(await write(nawaina, other, id, 'أنا في الطريق'));
  expect(wordsIn(await readChat(nawaina, captain, id))).toEqual(['أنا عند الباب الأزرق']);
});

test('AC-3 nobody else reads or writes, and nobody hears that there is something', async () => {
  const { nawaina } = world;
  const { id } = await rideIn(nawaina, 'accepted', { customer, captain });
  const { id: conversationId } = await readChat(nawaina, customer, id);
  const stranger = await newCustomer(nawaina, 'ليلى');
  const nothing = await chatOf(nawaina, stranger, randomUUID());
  expect(nothing.status).toBe(404);
  const same = ({ status, body }: { status: number; body: Json }) => [status, body.code, body.title];
  for (const phone of [stranger, other]) {
    expect(same(await chatOf(nawaina, phone, id))).toEqual(same(nothing));
    expect(same(await write(nawaina, phone, id, 'من أنت؟', { conversationId }))).toEqual(same(nothing));
    expect(same(await markRead(nawaina, phone, id, conversationId, 1))).toEqual(same(nothing));
  }
  expect((await chatOf(nawaina, { token: '' }, id)).status).toBe(401);
  // A conversation of one's own does not open another ride.
  const { id: mine } = await rideIn(nawaina, 'accepted', { customer: stranger, captain: other });
  expect((await write(nawaina, stranger, mine, 'سلام', { conversationId })).status).toBe(404);
  expect((await write(nawaina, stranger, id, 'سلام', { conversationId })).status).toBe(404);
});

test('AC-3 the team reads it only from an alarm on that ride, and each time stands in the log', async () => {
  const { nawaina } = world;
  const { id } = await rideIn(nawaina, 'accepted', { customer, captain });
  good(await write(nawaina, customer, id, 'لماذا تقف هنا؟'));
  good(await write(nawaina, captain, id, 'دقيقتان وأصل'));
  // What the team sees of a ride and of conversations never holds it.
  for (const path of [`rides/${id}`, 'conversations', 'live']) {
    expect(JSON.stringify(await panel(nawaina, support, 'GET', path))).not.toContain('لماذا تقف هنا؟');
  }
  const { id: conversationId } = await readChat(nawaina, customer, id);
  expect((await panelSays(nawaina, support, 'GET', `conversations/${conversationId}`)).status).toBe(404);
  const answer = { text: 'أهلًا', seen: 2 };
  expect(
    (await panelSays(nawaina, support, 'POST', `conversations/${conversationId}/answers`, answer)).status,
  ).toBe(404);
  expect((await panelSays(nawaina, support, 'POST', `alarms/${id}/chat`)).status).toBe(404);
  expect(await lines('ride_chat_read')).toEqual([]);

  const page = openPanel(nawaina, support);
  await page.ready;
  const outside = good(await press(nawaina, await newCustomer(nawaina, 'ليلى')));
  expect((await panelSays(nawaina, support, 'POST', `alarms/${outside.id}/chat`)).status).toBe(404);
  const alarm = good(await press(nawaina, customer, { rideId: id }));
  for (const times of [1, 2]) {
    const chat = await panel(nawaina, support, 'POST', `alarms/${alarm.id}/chat`);
    expect(chat.messages).toMatchObject([
      { by: 'customer', text: 'لماذا تقف هنا؟' },
      { by: 'captain', text: 'دقيقتان وأصل' },
    ]);
    expect(await lines('ride_chat_read')).toEqual(
      Array(times).fill({ staff_id: support.id, subject: id, new: { alarm: alarm.id } }),
    );
  }
  // The same request again is the same look, and shows nothing that was written after it.
  const key = randomUUID();
  const look = async () => {
    const answer = await send(nawaina, 'POST', `admin/alarms/${alarm.id}/chat`, {
      cookie: support.cookie,
      key,
    });
    return ((await answer.json()) as Json).messages;
  };
  const first = await look();
  expect(first).toHaveLength(2);
  good(await write(nawaina, captain, id, 'أنا عند الباب'));
  expect(await look()).toEqual(first);
  expect(await lines('ride_chat_read')).toHaveLength(3);
  expect((await panelSays(nawaina, accountant, 'POST', `alarms/${alarm.id}/chat`)).status).toBe(403);
  expect((await send(nawaina, 'POST', `admin/alarms/${alarm.id}/chat`)).status).toBe(401);
  await page.close();
});

test('AC-4 after 31 days it is gone, also when the server was off, and the day before it is there', async () => {
  const { nawaina } = world;
  const ended = async (text: string) => {
    const { id } = await rideIn(nawaina, 'accepted', { customer, captain });
    good(await write(nawaina, customer, id, text));
    good(await cancel(nawaina, customer, id));
    return id;
  };
  const old = await ended('سنمار العجيب');
  const young = await ended('شهرزاد العجيبة');
  await nawaina.stopServer();
  await letChatAge(nawaina, old, 31);
  await letChatAge(nawaina, young, 29, 23);
  await nawaina.startServer({ development: true, codes: 'terminal' });
  const left = async (id: string) =>
    (
      await nawaina.query(
        'select 1 from messages where conversation_id in (select id from conversations where ride_id = $1)',
        [id],
      )
    ).length;
  await expect.poll(() => left(old), { timeout: 20_000 }).toBe(0);
  expect(await left(young)).toBe(1);
  expect((await readChat(nawaina, customer, old)).messages).toEqual([]);
  expect(wordsIn(await readChat(nawaina, captain, young))).toEqual(['شهرزاد العجيبة']);
});

test('AC-4 before its time nobody can change or erase a message, not even the server', async () => {
  const { nawaina } = world;
  const { id } = await rideIn(nawaina, 'accepted', { customer, captain });
  good(await write(nawaina, customer, id, 'أنا قادم'));
  for (const attempt of [`update messages set text = 'لا'`, 'delete from messages']) {
    await expect(nawaina.query(attempt)).rejects.toThrow();
    await expect(nawaina.query(`set role nawaina_server; ${attempt}`)).rejects.toThrow();
  }
  expect(wordsIn(await readChat(nawaina, captain, id))).toEqual(['أنا قادم']);
});

test('AC-6 links and code come back as they were written, and 501 characters or none are refused', async () => {
  const { nawaina } = world;
  const { id } = await rideIn(nawaina, 'accepted', { customer, captain });
  const texts = [
    'https://example.com/?a=1&b=2',
    `<script>alert('1')</script> <b>عريض</b>`,
    `'; drop table messages; --`,
    'سطر\nوسطر',
    // Counted as people do: each of them is one, though a computer needs two places for it.
    '🚕'.repeat(500),
  ];
  for (const text of texts) good(await write(nawaina, customer, id, text));
  expect(wordsIn(await readChat(nawaina, captain, id))).toEqual(texts);
  for (const text of ['ا'.repeat(501), '🚕'.repeat(501), '', '   \n ', 'صفر\u0000']) {
    expect(await write(nawaina, customer, id, text)).toMatchObject({
      status: 400,
      body: { code: 'validation_failed' },
    });
  }
  expect((await readChat(nawaina, captain, id)).messages).toHaveLength(texts.length);
});

test('AC-7 after the server was away both read the same, and the open connection says that there is more', async () => {
  const { nawaina } = world;
  const { id } = await rideIn(nawaina, 'accepted', { customer, captain });
  good(await write(nawaina, customer, id, 'قبل'));
  await nawaina.stopServer();
  await nawaina.startServer({ development: true, codes: 'terminal' });
  const line = await listen(nawaina, captain);
  good(await write(nawaina, captain, id, 'بعد'));
  await until('the news on the open connection', async () =>
    line.messages.some(({ data }) => ((data.ride as Json | null)?.chat as Json | null)?.last === 2),
  );
  await line.close();
  const [mine, theirs] = [await readChat(nawaina, customer, id), await readChat(nawaina, captain, id)];
  expect(wordsIn(mine)).toEqual(['قبل', 'بعد']);
  expect(wordsIn(theirs)).toEqual(['قبل', 'بعد']);
});

test('AC-8 the words of a new message stand with the ride until they were read, for the other side alone', async () => {
  const { nawaina } = world;
  const { id } = await rideIn(nawaina, 'accepted', { customer, captain });
  const ofCustomer = async () => (good(await rideOf(nawaina, customer, id)) as Json).chat as Json;
  const ofCaptain = async () => ((good(await workOf(nawaina, captain)).ride as Json).chat ?? null) as Json;
  expect(await ofCustomer()).toMatchObject({ isOpen: true, last: 0, unread: 0, text: null });
  const line = await listen(nawaina, captain);
  good(await write(nawaina, customer, id, 'أنا عند الصيدلية'));
  // Within the time in which a person looks up, and not with the next look of the server after 15 seconds.
  await until(
    'the words on the page of the captain',
    async () =>
      line.messages.some(
        ({ data }) => ((data.ride as Json | null)?.chat as Json | null)?.text === 'أنا عند الصيدلية',
      ),
    3_000,
  );
  await line.close();
  good(await write(nawaina, customer, id, 'أمام الباب'));
  const chat = await ofCaptain();
  expect(chat).toMatchObject({ isOpen: true, last: 2, unread: 2, text: 'أمام الباب' });
  expect(await ofCustomer()).toMatchObject({ last: 2, unread: 0, text: null });
  good(await markRead(nawaina, captain, id, String(chat.id), 1));
  expect(await ofCaptain()).toMatchObject({ unread: 1, text: 'أمام الباب' });
  good(await markRead(nawaina, captain, id, String(chat.id), 2));
  expect(await ofCaptain()).toMatchObject({ unread: 0, text: null });
  // One that arrives late takes nothing back.
  good(await markRead(nawaina, captain, id, String(chat.id), 1));
  expect(await ofCaptain()).toMatchObject({ unread: 0 });
});

test('AC-8 no answer about the conversation holds a number or who the other one is', async () => {
  const { nawaina } = world;
  const { id } = await rideIn(nawaina, 'accepted', { customer, captain });
  const all = [
    good(await write(nawaina, customer, id, 'أنا قادم')),
    good(await write(nawaina, captain, id, 'وصلت')),
    await readChat(nawaina, customer, id),
    await readChat(nawaina, captain, id),
    good(await rideOf(nawaina, customer, id)),
    good(await workOf(nawaina, captain)),
  ];
  const said = JSON.stringify(all);
  for (const phone of [customer, captain]) {
    expect(said).not.toContain(phone.number);
    expect(said).not.toContain(phone.number.slice(-7));
    expect(said).not.toContain(phone.id);
  }
});

test('nothing of what people write reaches the log of the server or the table of requests', async () => {
  const { nawaina } = world;
  const { id } = await rideIn(nawaina, 'accepted', { customer, captain }, { from: HERE });
  good(await write(nawaina, customer, id, 'كلام لا يعرفه أحد'));
  await write(nawaina, customer, id, 'كلام لا يعرفه أحد'.repeat(40));
  await sleep(200);
  expect(nawaina.serverOutput()).not.toContain('كلام لا يعرفه أحد');
  const kept = await nawaina.query(`select phone_requests::text as row from phone_requests
    union all select admin_requests::text from admin_requests`);
  expect(JSON.stringify(kept)).not.toContain('كلام لا يعرفه أحد');
  expect((await ask(nawaina, 'GET', `rides/${id}/messages`, { token: customer.token })).status).toBe(200);
  expect(((await readChat(nawaina, customer, id)) as Chat).hasMore).toBe(false);
});
