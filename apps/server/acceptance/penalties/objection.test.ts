// S-028, AC-12: a customer who says that it is not so, and a person who decides. Sentence 12 of what the owner approved.
import { randomUUID } from 'node:crypto';
import {
  answerPenalty,
  askCaptain,
  cancelledLate,
  decidePenalty,
  didNotCome,
  driven,
  letObjectionsAge,
  object,
  objectionAt,
  objectionsAt,
  owedBy,
  type Penalty,
  penaltiesAt,
  startedAfter,
  waive,
} from '@nawaina/test-environment/penalties';
import { ask } from '@nawaina/test-environment/phones';
import {
  act,
  cancel,
  good,
  newCaptain,
  order,
  quoteFor,
  setAtWork,
  THERE,
} from '@nawaina/test-environment/rides';
import { openAccount } from '@nawaina/test-environment/staff';
import { afterAll, beforeAll, expect, test } from 'vitest';
import { type Penalties, startPenalties } from './world.ts';

let world: Penalties;
beforeAll(async () => {
  world = await startPenalties();
}, 120_000);
afterAll(() => world?.close());

const WORDS = 'كنت عند باب الجامع ولم أجده';
const WHY = 'كانت السيارة عند المكان أكثر من 5 دقائق.';
const MAP = 'كان المكان على الخريطة بعيدًا عن مكانه الصحيح.';
async function objected() {
  const two = await world.both();
  const penalty = await didNotCome(world.nawaina, two);
  const answer = good(await object(world.nawaina, two.customer, penalty.id, WORDS)) as never as Penalty;
  return { two, penalty, answer };
}

test('AC-12 RIDE-42 while it is looked at it is in no price, and it has a number and a deadline', async () => {
  const { nawaina, support, balanceOf } = world;
  const { two, penalty, answer } = await objected();
  expect(answer).toMatchObject({
    ...{ id: penalty.id, state: 'objected' },
    objection: { number: expect.stringMatching(/^T-\d+$/), words: WORDS, decision: null, isLate: false },
  });
  const hours = (new Date(answer.objection?.answerBy ?? 0).getTime() - Date.now()) / 3_600_000;
  expect(hours).toBeGreaterThan(47.9);
  expect(hours).toBeLessThan(48.1);
  expect(await owedBy(nawaina, two.customer)).toMatchObject({ owed: 0, penalties: [{ state: 'objected' }] });
  expect(good(await quoteFor(nawaina, two.customer)).cash).toMatchObject({ penalties: 0, due: 160_00 });
  await driven(nawaina, { ...two, captain: await newCaptain(nawaina) });
  expect(await balanceOf(two.captain)).toBe(0);
  // The captain reads that somebody objects, and not what was written.
  const [mine] = await penaltiesAt(nawaina, two.captain);
  expect(mine).toMatchObject({ id: penalty.id, state: 'objected', objection: { words: null } });
  expect(JSON.stringify(mine)).not.toContain(WORDS);
  const rows = await objectionsAt(nawaina, support);
  expect(rows).toContainEqual(
    expect.objectContaining({ id: penalty.id, amount: 50_00, state: 'open', isLate: false }),
  );
});

test('AC-12 a second objection, and one after the payment, are refused with words', async () => {
  const { nawaina, support } = world;
  const { two, penalty } = await objected();
  expect(await object(nawaina, two.customer, penalty.id)).toMatchObject({
    ...{ status: 409, body: { code: 'penalty_closed', reason: 'objected' } },
  });
  good(await decidePenalty(nawaina, support, penalty.id, 'keep', WHY));
  expect(await object(nawaina, two.customer, penalty.id)).toMatchObject({
    ...{ status: 409, body: { code: 'penalty_closed', reason: 'objected' } },
  });
  const payer = await world.both();
  const paid = await cancelledLate(nawaina, payer);
  await driven(nawaina, payer);
  expect(await object(nawaina, payer.customer, paid.id)).toMatchObject({
    ...{ status: 409, body: { code: 'penalty_closed', reason: 'paid' } },
  });
});

test('AC-12 objecting and waiving are refused while a running ride collects it, and possible afterwards', async () => {
  const { nawaina, support, both, balanceOf } = world;
  const first = await both();
  const penalty = await cancelledLate(nawaina, first);
  const two = { captain: await newCaptain(nawaina), customer: first.customer };
  const id = await startedAfter(nawaina, two);
  for (const answer of [
    await object(nawaina, first.customer, penalty.id),
    await waive(nawaina, support, first.customer, penalty.id),
  ]) {
    expect(answer).toMatchObject({ status: 409, body: { code: 'penalty_closed', reason: 'collecting' } });
  }
  // The captain may be without internet, with this sum on the screen.
  good(await act(nawaina, two.captain, id, 'finish', { place: THERE, received: 160_00 }));
  await setAtWork(nawaina, two.captain, false);
  good(await object(nawaina, first.customer, penalty.id));
  good(await decidePenalty(nawaina, support, penalty.id, 'waive', MAP));
  await driven(nawaina, two);
  expect(await balanceOf(first.captain)).toBe(0);
});

test('AC-12 both read the reason as it was written, whether it is kept or cancelled', async () => {
  const { nawaina, support, balanceOf } = world;
  for (const decision of ['keep', 'waive'] as const) {
    const { two, penalty } = await objected();
    const reason = decision === 'keep' ? WHY : MAP;
    const key = randomUUID();
    for (let time = 1; time <= 3; time += 1) {
      good(await decidePenalty(nawaina, support, penalty.id, decision, reason, key));
    }
    const isKept = decision === 'keep';
    const state = isKept ? 'open' : 'waived';
    const { penalties, owed } = await owedBy(nawaina, two.customer);
    expect(penalties).toMatchObject([
      { state, objection: { decision: isKept ? 'kept' : 'waived', reason, words: WORDS } },
    ]);
    expect(owed).toBe(isKept ? 50_00 : 0);
    expect(await penaltiesAt(nawaina, two.captain)).toMatchObject([{ state, objection: { reason } }]);
    // Decided once.
    expect(await decidePenalty(nawaina, support, penalty.id, 'waive', 'شيء آخر')).toMatchObject({
      ...{ status: 409, body: { code: 'penalty_closed' } },
    });
    await driven(nawaina, { ...two, captain: await newCaptain(nawaina) });
    expect(await balanceOf(two.captain)).toBe(isKept ? 50_00 : 0);
    // What was read stands no more on the first page.
    good(await ask(nawaina, 'POST', `penalties/${penalty.id}/read`, { token: two.captain.token, body: {} }));
    expect(await penaltiesAt(nawaina, two.captain)).toEqual([]);
  }
});

test('AC-12 the captain is asked once, answers once, and the decision does not wait for it', async () => {
  const { nawaina, support } = world;
  const { two, penalty } = await objected();
  expect((await answerPenalty(nawaina, two.captain, penalty.id, 'لم يأتِ')).status).toBe(409);
  good(await askCaptain(nawaina, support, penalty.id));
  expect((await askCaptain(nawaina, support, penalty.id)).status).toBe(409);
  const [mine] = await penaltiesAt(nawaina, two.captain);
  const hours = (new Date(mine?.objection?.asked?.until ?? 0).getTime() - Date.now()) / 3_600_000;
  expect(hours).toBeGreaterThan(23.9);
  expect(hours).toBeLessThan(24.1);
  // Nobody but this captain.
  const stranger = await newCaptain(nawaina);
  expect((await answerPenalty(nawaina, stranger, penalty.id, 'أنا')).status).toBe(404);
  expect((await object(nawaina, (await world.both()).customer, penalty.id)).status).toBe(404);
  const said = 'وقفت عند باب الجامع واتصلت به مرتين.';
  good(await answerPenalty(nawaina, two.captain, penalty.id, said));
  expect((await answerPenalty(nawaina, two.captain, penalty.id, 'مرة ثانية')).status).toBe(409);
  expect(await objectionAt(nawaina, support, penalty.id)).toMatchObject({
    ...{ words: WORDS, asked: { answer: said }, amount: 50_00, why: 'no_show' },
    ...{ customerBefore: 0, captainNoShows: 0 },
    facts: { metres: 0, waitedSeconds: expect.any(Number), calls: 0 },
  });
  // The customer does not read it.
  expect(JSON.stringify(await owedBy(nawaina, two.customer))).not.toContain(said);

  const other = await objected();
  good(await askCaptain(nawaina, support, other.penalty.id));
  good(await decidePenalty(nawaina, support, other.penalty.id, 'waive', MAP));
  expect((await answerPenalty(nawaina, other.two.captain, other.penalty.id, 'متأخر')).status).toBe(409);
});

test('AC-12 after 48 hours the owner sees it marked, before the others', async () => {
  const { nawaina, owner, support } = world;
  const old = await objected();
  await letObjectionsAge(nawaina, 49);
  const fresh = await objected();
  const rows = await objectionsAt(nawaina, owner);
  const at = (id: string) => rows.findIndex((row) => row.id === id);
  expect(rows[at(old.penalty.id)]).toMatchObject({ isLate: true });
  expect(rows[at(fresh.penalty.id)]).toMatchObject({ isLate: false });
  expect(at(old.penalty.id)).toBeLessThan(at(fresh.penalty.id));
  expect(await owedBy(nawaina, old.two.customer)).toMatchObject({
    penalties: [{ objection: { isLate: true } }],
  });
  good(await decidePenalty(nawaina, support, old.penalty.id, 'waive', MAP));
});

test('AC-12 an objection and an order at the same moment: one of them wins, and nobody pays more than was said', async () => {
  const { nawaina, both } = world;
  for (let round = 1; round <= 8; round += 1) {
    const two = await both();
    const penalty = await cancelledLate(nawaina, two);
    const told = good(await quoteFor(nawaina, two.customer));
    expect(told.cash).toMatchObject({ due: 210_00 });
    const [ordered, said] = await Promise.all([
      order(nawaina, two.customer, told.id),
      object(nawaina, two.customer, penalty.id),
    ]);
    const ride = good(ordered) as { id: string; cash: { penalties: number; due: number } };
    const isObjected = said.status < 300;
    if (!isObjected) expect(said.body).toMatchObject({ code: 'penalty_closed', reason: 'collecting' });
    expect(ride.cash).toMatchObject(
      isObjected ? { penalties: 0, due: 160_00 } : { penalties: 50_00, due: 210_00 },
    );
    good(await cancel(nawaina, two.customer, ride.id));
  }
});

test('AC-12 and AC-14 nobody decides without the permission, and every decision is in the log', async () => {
  const { nawaina, owner, support, accountant } = world;
  const { penalty } = await objected();
  const phoneAgent = await openAccount(nawaina, 'phoneAgent', 'هدى المجرّبة');
  for (const staff of [accountant, phoneAgent]) {
    for (const answer of [
      await decidePenalty(nawaina, staff, penalty.id, 'waive', MAP),
      await askCaptain(nawaina, staff, penalty.id),
    ]) {
      expect(answer).toMatchObject({ status: 403, body: { code: 'not_allowed' } });
    }
  }
  good(await decidePenalty(nawaina, support, penalty.id, 'keep', WHY));
  const [line] = await nawaina.query<Record<string, unknown>>(
    `select staff_id::text as who, subject, new from audit_log where action = 'penalty_kept' order by id desc limit 1`,
  );
  expect(line).toMatchObject({ who: support.id, subject: penalty.ride.id, new: { penalty: penalty.id } });
  void owner;
});
