// S-026, AC-7 to AC-9, AC-11 and the end of AC-1: a complaint from the ride to the answer that both read. Sentence 22 of
// what the owner approved.
import { randomUUID } from 'node:crypto';
import {
  answerComplaint,
  askAbout,
  askOther,
  casesOf,
  closeComplaint,
  complain,
  complained,
  complaintAt,
  complaintOf,
  complaintsAt,
  letCasesAge,
  listedCase,
  readWarning,
  refunded,
  takeBack,
  warn,
} from '@nawaina/test-environment/complaints';
import { statementOf } from '@nawaina/test-environment/corrections';
import {
  act,
  cancel,
  clearStreets,
  good,
  type Json,
  listen,
  newCaptain,
  newCustomer,
  orderNow,
  rideIn,
  setAtWork,
  THERE,
  until,
} from '@nawaina/test-environment/rides';
import { panel, panelSays } from '@nawaina/test-environment/safety';
import { letChatAge, readChat, wordsIn, write } from '@nawaina/test-environment/writing';
import { afterAll, beforeAll, beforeEach, expect, test } from 'vitest';
import { countedOf } from '../corrections/world.ts';
import { type Complaints, startComplaints } from './world.ts';

let world: Complaints;
beforeAll(async () => {
  world = await startComplaints();
}, 120_000);
afterAll(() => world?.close());
beforeEach(() => clearStreets(world.nawaina));
const HOUR = 3_600_000;
const lines = (action: string, subject: string) =>
  world.nawaina.query<{ staff_id: string; new: Json }>(
    'select staff_id, new from audit_log where action = $1 and subject = $2 order by id',
    [action, subject],
  );

test('AC-1 closed without action both read the reason as it was written, and nothing moves', async () => {
  const { nawaina, support, balanceOf } = world;
  const { captain, customer, rideId } = await world.ride(150_00);
  const words = 'كان يتكلم في الهاتف طوال الطريق.';
  const { id, number } = await complained(nawaina, customer, rideId, { kind: 'captain_rude', words });
  expect(number).toMatch(/^S-\d+$/);
  const before = await balanceOf(captain);
  // The captain, who has not been asked, does not hear of it yet.
  expect((await askAbout(nawaina, captain, id)).status).toBe(404);
  expect(await casesOf(nawaina, captain, 'captain')).toMatchObject({ asked: [], closed: [] });
  const reason = 'تكلمنا مع الاثنين، ولم نجد خطأ.';
  const answers = await Promise.all([1, 2, 3, 4, 5].map(() => closeComplaint(nawaina, support, id, reason)));
  expect(countedOf(answers)).toEqual({ counted: 1, codes: ['complaint_closed'] });
  for (const phone of [customer, captain]) {
    expect(await complaintOf(nawaina, phone, id)).toMatchObject({ state: 'closed', reason, refund: null });
  }
  // Told once, and gone from the first page when it was read.
  for (const [phone, app] of [
    [customer, 'customer'],
    [captain, 'captain'],
  ] as const) {
    expect((await casesOf(nawaina, phone, app)).closed.map((one) => one.id)).toEqual([id]);
  }
  expect((await listedCase(nawaina, customer, 'customer', rideId)).complaint).toMatchObject({ id, reason });
  expect((await listedCase(nawaina, captain, 'captain', rideId)).complaint).toBeNull();
  expect(await balanceOf(captain)).toBe(before);
  expect((await closeComplaint(nawaina, support, id, ' ')).status).toBe(400);
});

test('AC-7 MON-20 the other side is asked and has 24 hours, and its answer reaches the page of the team', async () => {
  const { nawaina, support } = world;
  const { captain, customer, complaint } = await world.complaint(150_00, 200_00);
  expect(new Date(complaint.answerBy).getTime() - Date.now()).toBeGreaterThan(47.9 * HOUR);
  expect(new Date(complaint.answerBy).getTime() - Date.now()).toBeLessThan(48.1 * HOUR);
  const line = await listen(nawaina, captain);
  const answers = await Promise.all([1, 2, 3].map(() => askOther(nawaina, support, complaint.id)));
  expect(countedOf(answers).counted).toBe(1);
  // By itself, on the open connection.
  await until('the question on the phone', async () =>
    line.messages.some(({ data }) => (data.cases as { asked?: Json[] } | undefined)?.asked?.length === 1),
  );
  await line.close();
  const [question] = (await casesOf(nawaina, captain, 'captain')).asked;
  expect(question).toMatchObject({
    id: complaint.id,
    isMine: false,
    kind: 'paid_more',
    paid: 200_00,
    words: null,
  });
  const left = new Date(question?.asked?.until ?? 0).getTime() - Date.now();
  expect(left / HOUR).toBeGreaterThan(23.9);
  expect(left / HOUR).toBeLessThan(24.1);
  // Neither side hears who the other one is, nor what exactly was written.
  expect(JSON.stringify(question)).not.toContain('خالد');

  expect((await answerComplaint(nawaina, customer, complaint.id, 'أنا الكابتن')).status).toBe(409);
  const key = randomUUID();
  const said = 'استلمت 150 فقط';
  const first = good(await answerComplaint(nawaina, captain, complaint.id, said, key));
  expect(good(await answerComplaint(nawaina, captain, complaint.id, said, key))).toEqual(first);
  expect((await answerComplaint(nawaina, captain, complaint.id, 'غيرت رأيي')).status).toBe(409);
  expect(await complaintAt(nawaina, support, complaint.id)).toMatchObject({ asked: { answer: said } });
  expect((await complaintOf(nawaina, customer, complaint.id)).asked).toMatchObject({
    ...{ isAnswered: true, isOver: false, answer: null },
  });
  expect((await casesOf(nawaina, captain, 'captain')).asked).toEqual([]);
});

test('AC-7 after 24 hours without an answer it can be decided, the customer reads that none came, and a late one is refused', async () => {
  const { nawaina, support } = world;
  const { captain, customer, complaint } = await world.complaint(150_00, 200_00);
  good(await askOther(nawaina, support, complaint.id));
  await letCasesAge(nawaina, 23);
  expect((await complaintOf(nawaina, customer, complaint.id)).asked).toMatchObject({ isOver: false });
  await letCasesAge(nawaina, 2);
  expect((await complaintOf(nawaina, customer, complaint.id)).asked).toMatchObject({
    ...{ isAnswered: false, isOver: true },
  });
  expect(await answerComplaint(nawaina, captain, complaint.id, 'تأخرت')).toMatchObject({
    ...{ status: 409, body: { code: 'complaint_closed' } },
  });
  expect((await casesOf(nawaina, captain, 'captain')).asked).toEqual([]);
  await refunded(nawaina, support, complaint.id, 200_00);
  expect((await complaintOf(nawaina, customer, complaint.id)).asked).toMatchObject({ isAnswered: false });
});

test('AC-7 after 48 hours the owner sees it marked and first, and whoever waits reads it', async () => {
  const { nawaina, support, owner } = world;
  const old = await world.complaint(150_00, 200_00);
  await letCasesAge(nawaina, 47);
  expect(await complaintOf(nawaina, old.customer, old.complaint.id)).toMatchObject({ isLate: false });
  await letCasesAge(nawaina, 2);
  const young = await world.complaint(150_00, 200_00);
  expect(await complaintOf(nawaina, old.customer, old.complaint.id)).toMatchObject({ isLate: true });
  for (const staff of [owner, support]) {
    const { complaints } = await complaintsAt(nawaina, staff);
    const at = (id: string) => complaints.findIndex((one) => one.id === id);
    expect(complaints[at(old.complaint.id)]).toMatchObject({ isLate: true, state: 'open' });
    expect(complaints[at(young.complaint.id)]).toMatchObject({ isLate: false });
    expect(at(old.complaint.id)).toBeLessThan(at(young.complaint.id));
  }
  // An answer that came late is still an answer, and the mark goes.
  good(await closeComplaint(nawaina, support, old.complaint.id, 'نعتذر عن التأخر.'));
  expect(await complaintOf(nawaina, old.customer, old.complaint.id)).toMatchObject({
    ...{ state: 'closed', isLate: false },
  });
});

test('AC-8 RIDE-33 the page of a complaint shows the ride, both sides, what came before, and the chat only with a line in the log', async () => {
  const { nawaina, support, accountant } = world;
  const both = await world.both();
  const { id: rideId, price } = await rideIn(nawaina, 'in_progress', both);
  good(await act(nawaina, both.captain, rideId, 'finish', { place: THERE, received: price }));
  await setAtWork(nawaina, both.captain, false);
  const text = 'طلب مني زيادة، ودفعت.';
  const { id } = await complained(nawaina, both.customer, rideId, { paid: price + 50_00, words: text });
  const page = await complaintAt(nawaina, support, id);
  expect(page).toMatchObject({
    ...{ side: 'customer', kind: 'paid_more', words: text, paid: price + 50_00, state: 'open' },
    ride: { id: rideId, price, cashDue: price, received: price },
    ...{ customer: { name: 'خالد الحسن' }, captain: { name: 'أحمد العلي' }, before: 0 },
  });
  const ride = page.ride as Json;
  expect(ride.startedAt).toBeTruthy();
  expect(ride.endedAt).toBeTruthy();
  expect((ride.line as unknown[]).length).toBeGreaterThan(1);
  expect(await lines('ride_chat_read', rideId)).toEqual([]);
  const chat = await panel(nawaina, support, 'POST', `complaints/${id}/chat`);
  expect(chat.messages).toEqual([]);
  expect(await lines('ride_chat_read', rideId)).toEqual([{ staff_id: support.id, new: { complaint: id } }]);
  expect((await panelSays(nawaina, accountant, 'POST', `complaints/${id}/chat`)).status).toBe(403);
  expect((await panelSays(nawaina, support, 'POST', `complaints/${randomUUID()}/chat`)).status).toBe(404);
  // The next one against the same captain says that there was one.
  good(await closeComplaint(nawaina, support, id, 'لم نجد خطأ'));
  const next = await world.ride(150_00, 150_00, {
    captain: both.captain,
    customer: await newCustomer(nawaina),
  });
  const second = await complained(nawaina, next.customer, next.rideId, { paid: 200_00 });
  expect(await complaintAt(nawaina, support, second.id)).toMatchObject({ before: 1 });
});

test('AC-8 a customer who claims to have paid more again and again is seen, whoever the captain was', async () => {
  const { nawaina, support } = world;
  const customer = await newCustomer(nawaina);
  const seen: unknown[] = [];
  const all: string[] = [];
  for (let time = 1; time <= 3; time += 1) {
    const captain = await newCaptain(nawaina);
    const { complaint } = await world.complaint(150_00, 200_00, { captain, customer });
    const { before, own } = await complaintAt(nawaina, support, complaint.id);
    seen.push([before, own]);
    all.push(complaint.id);
    if (time === 1) await refunded(nawaina, support, complaint.id, 200_00);
    // Or the ride after it would cost less.
    if (time === 1) good(await takeBack(nawaina, support, complaint.id));
    if (time === 2) good(await closeComplaint(nawaina, support, complaint.id, 'لم نجد خطأ'));
  }
  expect(seen).toEqual([
    [0, { complaints: 0, refunds: 0 }],
    [0, { complaints: 1, refunds: 0 }],
    [0, { complaints: 2, refunds: 0 }],
  ]);
  await refunded(nawaina, support, all[2] as string, 200_00);
  const captain = await newCaptain(nawaina);
  const { rideId } = await world.ride(150_00, 100_00, { captain, customer });
  const last = await complained(nawaina, customer, rideId, { paid: 150_00 });
  expect(await complaintAt(nawaina, support, last.id)).toMatchObject({
    ...{ before: 0, own: { complaints: 3, refunds: 1 } },
  });
});

test('AC-8 the chat of a ride stays 90 days after the end of its complaint, and then it is gone', async () => {
  const { nawaina, support } = world;
  const ended = async (words: string) => {
    const both = await world.both();
    const { id } = await rideIn(nawaina, 'accepted', both);
    good(await write(nawaina, both.customer, id, words));
    good(await cancel(nawaina, both.customer, id));
    await setAtWork(nawaina, both.captain, false);
    return { ...both, id };
  };
  const about = async (words: string) => {
    const ride = await ended(words);
    const { id } = await complained(nawaina, ride.customer, ride.id, {
      kind: 'other',
      words: 'ألغيت لأنه تأخر',
    });
    return { ...ride, complaintId: id };
  };
  const without = await ended('بلا شكوى');
  const open = await about('شكوى مفتوحة');
  const old = await about('شكوى قديمة');
  const young = await about('شكوى حديثة');
  good(await closeComplaint(nawaina, support, old.complaintId, 'شكرًا لك'));
  await letCasesAge(nawaina, 2 * 24);
  good(await closeComplaint(nawaina, support, young.complaintId, 'شكرًا لك'));
  await nawaina.stopServer();
  await letCasesAge(nawaina, 89 * 24);
  for (const { id } of [without, open, old, young]) await letChatAge(nawaina, id, 91);
  await nawaina.startServer({ development: true, codes: 'terminal' });
  const left = async (id: string) =>
    (
      await nawaina.query(
        'select 1 from messages where conversation_id in (select id from conversations where ride_id = $1)',
        [id],
      )
    ).length;
  await expect.poll(() => left(old.id), { timeout: 20_000 }).toBe(0);
  await expect.poll(() => left(without.id), { timeout: 20_000 }).toBe(0);
  expect([await left(open.id), await left(young.id)]).toEqual([1, 1]);
  expect(wordsIn(await readChat(nawaina, open.customer, open.id))).toEqual(['شكوى مفتوحة']);
  const chat = await panel(nawaina, support, 'POST', `complaints/${young.complaintId}/chat`);
  expect(chat.messages).toMatchObject([{ by: 'customer', text: 'شكوى حديثة' }]);
});

test('AC-9 a captain complains, the customer is asked and answers, and the captain gets a written answer', async () => {
  const { nawaina, support, balanceOf } = world;
  const { captain, customer, rideId } = await world.ride(150_00);
  const words = 'انسكب العصير على المقعد.';
  const { id } = await complained(nawaina, captain, rideId, { kind: 'car_damage', words });
  // One per side, so the customer still has theirs.
  const mine = await complained(nawaina, customer, rideId, { kind: 'driving', words: 'كان مسرعًا' });
  expect(mine.id).not.toBe(id);
  good(await askOther(nawaina, support, id));
  const [question] = (await casesOf(nawaina, customer, 'customer')).asked;
  expect(question).toMatchObject({ id, isMine: false, kind: 'car_damage', words: null });
  expect(JSON.stringify(question)).not.toContain('العصير');
  good(await answerComplaint(nawaina, customer, id, 'نعم، وأعتذر.'));
  expect(await complaintAt(nawaina, support, id)).toMatchObject({
    ...{ side: 'captain', asked: { answer: 'نعم، وأعتذر.' } },
  });
  // Money goes back to customers alone.
  expect(
    (await panelSays(nawaina, support, 'POST', `complaints/${id}/refund`, { paid: 200_00, reason: 'لا' }))
      .status,
  ).toBeGreaterThanOrEqual(400);
  const reason = 'تكلمنا مع الزبون ونبّهناه.';
  const before = await balanceOf(captain);
  good(await closeComplaint(nawaina, support, id, reason));
  expect(await complaintOf(nawaina, captain, id)).toMatchObject({ isMine: true, state: 'closed', reason });
  expect((await listedCase(nawaina, captain, 'captain', rideId)).complaint).toMatchObject({ id, reason });
  // It was written to the captain alone.
  expect((await casesOf(nawaina, customer, 'customer')).closed).toEqual([]);
  expect(await complaintOf(nawaina, customer, id)).toMatchObject({ state: 'closed', reason: null });
  expect(await balanceOf(captain)).toBe(before);
  expect((await statementOf(nawaina, captain)).lines).toHaveLength(1);
});

test('AC-11 a warning stands until it was read, holds the words that were sent, and stops nothing', async () => {
  const { nawaina, support } = world;
  const { captain, customer, complaint } = await world.complaint(150_00, 200_00);
  const words = 'السعر مقفل ولا يزيد بسبب الزحام.\nنرجو أن تلتزم به.';
  good(await warn(nawaina, support, complaint.id, words));
  // It does not close the complaint.
  expect(await complaintOf(nawaina, customer, complaint.id)).toMatchObject({ state: 'open' });
  const warning = async () => (await casesOf(nawaina, captain, 'captain')).warning;
  const first = await warning();
  expect(first).toMatchObject({ words, by: 'ريم' });
  expect(JSON.stringify(first)).not.toContain('خالد');
  // Meanwhile the captain works as always, and it is still there.
  const next = await world.ride(150_00, 150_00, { captain, customer: await newCustomer(nawaina) });
  expect(next.rideId).toBeTruthy();
  expect(await warning()).toEqual(first);
  const id = first?.id as string;
  expect((await readWarning(nawaina, customer, id)).status).toBe(404);
  good(await readWarning(nawaina, captain, id));
  good(await readWarning(nawaina, captain, id));
  expect(await warning()).toBeNull();
  // Nobody changes afterwards what was sent.
  await expect(nawaina.query(`update warnings set words = 'لا شيء' where id = $1`, [id])).rejects.toThrow();
});

test('which rides somebody can complain about, and who hears nothing', async () => {
  const { nawaina } = world;
  const both = await world.both();
  const about = { kind: 'other', words: 'أريد أن أشتكي' } as const;
  // Nobody accepted it.
  const { id: lonely } = await orderNow(nawaina, both.customer);
  expect((await complain(nawaina, both.customer, lonely, about)).status).toBe(409);
  good(await cancel(nawaina, both.customer, lonely));
  expect(await complain(nawaina, both.customer, lonely, about)).toMatchObject({
    ...{ status: 409, body: { code: 'complaint_closed', reason: 'no_captain' } },
  });
  // Under way, and then cancelled.
  const { id } = await rideIn(nawaina, 'accepted', both);
  expect((await complain(nawaina, both.customer, id, about)).status).toBe(409);
  good(await cancel(nawaina, both.customer, id));
  await setAtWork(nawaina, both.captain, false);
  const complaint = await complained(nawaina, both.customer, id, about);
  const stranger = await world.both();
  for (const phone of [stranger.customer, stranger.captain]) {
    expect((await askAbout(nawaina, phone, complaint.id)).status).toBe(404);
    expect((await answerComplaint(nawaina, phone, complaint.id, 'أنا هنا')).status).toBe(404);
    expect((await complain(nawaina, phone, id, about)).status).toBe(404);
  }
  expect((await complain(nawaina, { token: '' }, id, about)).status).toBe(401);
});

test('nothing of what people write in a complaint reaches the log of the server or the table of requests', async () => {
  const { nawaina, support } = world;
  const { customer, captain, rideId } = await world.ride(150_00);
  const words = 'كلام لا يعرفه أحد';
  const { id } = await complained(nawaina, customer, rideId, { kind: 'other', words });
  await complain(nawaina, customer, rideId, { kind: 'other', words: words.repeat(60) });
  good(await askOther(nawaina, support, id));
  good(await answerComplaint(nawaina, captain, id, words));
  expect(nawaina.serverOutput()).not.toContain(words);
  const kept = await nawaina.query(`select phone_requests::text as row from phone_requests
    union all select admin_requests::text from admin_requests union all select audit_log::text from audit_log`);
  expect(JSON.stringify(kept)).not.toContain(words);
});
