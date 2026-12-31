// S-024, AC-5 (and AC-4, AC-6 for the same words): the lasting conversation with the team.
import { randomUUID } from 'node:crypto';
import {
  type Captain,
  type Customer,
  good,
  type Json,
  newCaptain,
  newCustomer,
} from '@nawaina/test-environment/rides';
import { panel, panelSays } from '@nawaina/test-environment/safety';
import { openAccount, type Staff } from '@nawaina/test-environment/staff';
import { newWorking, suspend, type Working } from '@nawaina/test-environment/working';
import { letTeamChatAge, teamChatOf, wordsIn, writeToTeam } from '@nawaina/test-environment/writing';
import { afterAll, beforeAll, beforeEach, expect, test } from 'vitest';
import { type Rides, startRides } from '../rides/world.ts';

let world: Rides;
let layla: Customer;
let khaled: Customer;
let captain: Captain;
let reem: Staff;
let huda: Staff;
let accountant: Staff;
beforeAll(async () => {
  world = await startRides();
  const { nawaina } = world;
  [layla, khaled, captain] = await Promise.all([
    newCustomer(nawaina, 'ليلى'),
    newCustomer(nawaina),
    newCaptain(nawaina),
  ]);
  reem = await openAccount(nawaina, 'support', 'ريم المجرّبة');
  huda = await openAccount(nawaina, 'support', 'هدى المجرّبة');
  accountant = await openAccount(nawaina, 'accountant', 'ماهر المجرّب');
});
beforeEach(() =>
  world.nawaina.query('set session_replication_role = replica; truncate conversations cascade'),
);
afterAll(() => world?.close());

type Row = Json & { id: string; name: string; side: string; waitsSince: string | null; text: string };
const list = async (staff = reem) =>
  (await panel(world.nawaina, staff, 'GET', 'conversations')) as Json & {
    waiting: number;
    conversations: Row[];
  };
const rowOf = async (name: string) =>
  (await list()).conversations.find((row) => row.name.startsWith(name)) as Row;
type Page = Json & { id: string; messages: (Json & { number: number; text: string; name: string | null })[] };
const open = async (id: string, staff = reem) =>
  (await panel(world.nawaina, staff, 'GET', `conversations/${id}`)) as Page;
const answer = async (staff: Staff, id: string, text: string, seen: number) =>
  (await panel(world.nawaina, staff, 'POST', `conversations/${id}/answers`, { text, seen })) as Page;

test('AC-5 whoever waits longest stands first, and whoever has an answer below', async () => {
  const { nawaina } = world;
  good(await writeToTeam(nawaina, layla, 'نسيت حقيبتي'));
  good(await writeToTeam(nawaina, captain, 'لا تصلني طلبات'));
  good(await writeToTeam(nawaina, khaled, 'سؤال عن السعر'));
  // A second message does not send anybody back in the row.
  good(await writeToTeam(nawaina, layla, 'هي سوداء'));
  const { conversations, waiting } = await list();
  expect(waiting).toBe(3);
  expect(conversations).toMatchObject([
    { name: 'ليلى الحسن', side: 'customer', text: 'هي سوداء' },
    { name: 'أحمد العلي', side: 'captain', text: 'لا تصلني طلبات' },
    { name: 'خالد الحسن', side: 'customer', text: 'سؤال عن السعر' },
  ]);
  await answer(reem, (await rowOf('ليلى')).id, 'سنبحث عنها', 2);
  const after = await list();
  expect(after.waiting).toBe(2);
  expect(after.conversations.map(({ name }) => name)).toEqual(['أحمد العلي', 'خالد الحسن', 'ليلى الحسن']);
  expect(after.conversations.at(-1)?.waitsSince).toBeNull();
});

test('AC-5 the answer comes with the first name of whoever gave it, and no more of them', async () => {
  const { nawaina } = world;
  good(await writeToTeam(nawaina, layla, 'سؤال عن السعر'));
  expect(await teamChatOf(nawaina, layla)).toMatchObject({ unread: 0 });
  await answer(reem, (await rowOf('ليلى')).id, 'نراجع رحلتك الآن.', 1);
  const chat = await teamChatOf(nawaina, layla);
  expect(chat).toMatchObject({
    unread: 1,
    messages: [
      { text: 'سؤال عن السعر', isMine: true, from: null },
      { text: 'نراجع رحلتك الآن.', isMine: false, from: 'ريم' },
    ],
  });
  const said = JSON.stringify(chat);
  for (const secret of ['المجرّبة', reem.email, reem.id]) expect(said).not.toContain(secret);
  // Only what is new, for a phone that asks again and again.
  expect(wordsIn(await teamChatOf(nawaina, layla, 1))).toEqual(['نراجع رحلتك الآن.']);
  // Somebody else has a conversation of their own.
  expect((await teamChatOf(nawaina, khaled)).messages).toEqual([]);
});

test('AC-5 two who answer at once see the answer of each other, and nobody who writes meanwhile is forgotten', async () => {
  const { nawaina } = world;
  good(await writeToTeam(nawaina, layla, 'سؤال عن السعر'));
  const { id } = await rowOf('ليلى');
  await Promise.all([answer(reem, id, 'أهلًا ليلى', 1), answer(huda, id, 'مرحبًا ليلى', 1)]);
  for (const staff of [reem, huda]) {
    const { messages } = await open(id, staff);
    expect(
      messages
        .slice(1)
        .map(({ name }) => name)
        .toSorted(),
    ).toEqual(['ريم المجرّبة', 'هدى المجرّبة']);
  }
  // The answer itself brings what the page did not have yet.
  expect((await answer(huda, id, 'هل بقي سؤال؟', 3)).messages.map(({ number }) => number)).toEqual([
    1, 2, 3, 4,
  ]);
  good(await writeToTeam(nawaina, layla, 'نعم، سؤال ثانٍ'));
  // Written without having seen it: the question goes on waiting.
  await answer(reem, id, 'شكرًا لك', 4);
  expect((await rowOf('ليلى')).waitsSince).not.toBeNull();
  await answer(reem, id, 'تفضلي', 6);
  expect((await rowOf('ليلى')).waitsSince).toBeNull();
});

test('AC-5 only whoever answers people reads and answers, and the owner decides who that is', async () => {
  const { nawaina, owner } = world;
  good(await writeToTeam(nawaina, layla, 'سؤال عن السعر'));
  const { id } = await rowOf('ليلى');
  for (const [method, path, body] of [
    ['GET', 'conversations', undefined],
    ['GET', `conversations/${id}`, undefined],
    ['POST', `conversations/${id}/answers`, { text: 'أهلًا', seen: 1 }],
  ] as const) {
    expect((await panelSays(nawaina, accountant, method, path, body)).status).toBe(403);
  }
  expect((await list(owner)).waiting).toBe(1);
  expect((await panelSays(nawaina, reem, 'GET', `conversations/${randomUUID()}`)).status).toBe(404);
});

test('AC-5 somebody who is suspended reaches the team like everybody', async () => {
  const { nawaina } = world;
  const reviewer = await openAccount(nawaina, 'captainReviewer', 'سناء المجرّبة');
  const stopped: Working = await newWorking(nawaina, reviewer);
  await suspend(nawaina, reviewer, stopped);
  good(await writeToTeam(nawaina, stopped, 'لماذا أوقفتموني؟'));
  expect(wordsIn(await teamChatOf(nawaina, stopped))).toEqual(['لماذا أوقفتموني؟']);
});

test('AC-1 and AC-6 the same words once, however often they are sent, and as plain text', async () => {
  const { nawaina } = world;
  const key = randomUUID();
  const text = '<img src=x onerror=alert(1)> https://example.com';
  const sent = await Promise.all([1, 2, 3, 4, 5].map(() => writeToTeam(nawaina, layla, text, key)));
  for (const one of sent) expect(good(one)).toEqual(good(sent[0] as (typeof sent)[number]));
  const { id } = await rowOf('ليلى');
  expect((await open(id)).messages.map((message) => message.text)).toEqual([text]);
  expect((await writeToTeam(nawaina, layla, 'ا'.repeat(501))).status).toBe(400);
  const long = { text: 'ا'.repeat(501), seen: 1 };
  expect((await panelSays(nawaina, reem, 'POST', `conversations/${id}/answers`, long)).status).toBe(400);
});

test('AC-4 with the team a message lasts 365 days, each by itself', async () => {
  const { nawaina } = world;
  good(await writeToTeam(nawaina, layla, 'سؤال قديم'));
  await nawaina.stopServer();
  await letTeamChatAge(nawaina, layla, 366);
  await nawaina.startServer({ development: true, codes: 'terminal' });
  await expect.poll(async () => (await teamChatOf(nawaina, layla)).messages, { timeout: 20_000 }).toEqual([]);
  good(await writeToTeam(nawaina, layla, 'سؤال جديد'));
  await nawaina.stopServer();
  await letTeamChatAge(nawaina, layla, 364);
  await nawaina.startServer({ development: true, codes: 'terminal' });
  await new Promise((done) => setTimeout(done, 2_500));
  expect(wordsIn(await teamChatOf(nawaina, layla))).toEqual(['سؤال جديد']);
});
