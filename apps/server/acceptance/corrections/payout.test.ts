// S-022, AC-7: a captain takes home what they paid in and did not use. Sentence 21 of what the owner approved.
import {
  accountOf,
  cancelPayout,
  close,
  correct,
  corrected,
  offerPayout,
  payOut,
  statementOf,
  writePayout,
} from '@nawaina/test-environment/corrections';
import { letHandoverAge, moneyOf, offerTopUp, say, topUp } from '@nawaina/test-environment/money';
import { good } from '@nawaina/test-environment/rides';
import { suspend } from '@nawaina/test-environment/working';
import * as fc from 'fast-check';
import { afterAll, beforeAll, expect, test } from 'vitest';
import { type Corrections, countedOf, startCorrections } from './world.ts';

let world: Corrections;
beforeAll(async () => {
  world = await startCorrections();
});
afterAll(() => world?.close());

type Whose = { id: string };
const gift = async (captain: Whose, amount: number) => {
  const { nawaina, support, accountant } = world;
  const { id, state } = await corrected(nawaina, support, { captainId: captain.id, amount }, 'هدية من نوينا');
  if (state === 'waiting') good(await close(nawaina, accountant, id, 'approve'));
};
const most = async (captain: Whose) =>
  (await accountOf(world.nawaina, world.accountant, captain)).refund.most;

test('AC-7 300 paid in, 50 as a gift and 100 taken: at most 250 come back', async () => {
  const { nawaina, agent, accountant, balanceOf, expectSound } = world;
  const two = await world.both();
  const { captain } = two;
  await topUp(nawaina, agent, captain, 300_00);
  await gift(captain, 50_00);
  await world.terms({ capRide: 400_00, capDay: 1_000_00 });
  await world.ride(1_000_00, 1_000_00, two);
  expect(await balanceOf(captain)).toBe(250_00);
  expect(await most(captain)).toBe(250_00);
  expect((await statementOf(nawaina, captain)).refund).toEqual({ most: 250_00 });
  expect(await writePayout(nawaina, accountant, captain, 260_00)).toMatchObject({
    ...{ status: 409, body: { code: 'more_than_refundable' } },
  });

  const written = await offerPayout(nawaina, accountant, captain, 250_00);
  // The question stands on the phone, and nothing has moved.
  expect(await balanceOf(captain)).toBe(250_00);
  expect((await moneyOf(nawaina, captain)).handover).toMatchObject({
    ...{ id: written.id, kind: 'payout', state: 'waiting', amount: 250_00, by: 'دعاء' },
  });
  const fifty = await Promise.all(
    Array.from({ length: 50 }, () => say(nawaina, captain, written.id, 'confirm')),
  );
  expect(countedOf(fifty)).toEqual({ counted: 1, codes: ['handover_over'] });
  expect(await balanceOf(captain)).toBe(0);
  expect((await statementOf(nawaina, captain)).lines[0]).toMatchObject({
    ...{ kind: 'payout', amount: -250_00, balanceAfter: 0, by: 'دعاء' },
  });
  expect(await most(captain)).toBe(0);
  await world.terms();
  await expectSound();
});

test('AC-7 300 paid in and all of it used, then 200 as a gift: nothing comes back', async () => {
  const { nawaina, agent, accountant, balanceOf } = world;
  const two = await world.both();
  await topUp(nawaina, agent, two.captain, 300_00);
  await world.terms({ capRide: 400_00, capDay: 1_000_00 });
  await world.ride(3_000_00, 3_000_00, two);
  await world.terms();
  expect(await balanceOf(two.captain)).toBe(0);
  await gift(two.captain, 200_00);
  expect(await balanceOf(two.captain)).toBe(200_00);
  expect(await most(two.captain)).toBe(0);
  expect(await writePayout(nawaina, accountant, two.captain, 10_00)).toMatchObject({
    ...{ status: 409, body: { code: 'more_than_refundable' } },
  });
});

test('AC-7 only whole tens: of 248 he gets 240, and 8 stay', async () => {
  const { nawaina, agent, accountant, balanceOf } = world;
  const two = await world.both();
  await topUp(nawaina, agent, two.captain, 260_00);
  await world.ride(120_00, 120_00, two);
  expect(await balanceOf(two.captain)).toBe(248_00);
  expect(await most(two.captain)).toBe(240_00);
  expect((await writePayout(nawaina, accountant, two.captain, 245_00)).status).toBe(400);
  await payOut(nawaina, accountant, two.captain, 240_00);
  expect(await balanceOf(two.captain)).toBe(8_00);
});

test('AC-7 a commission that comes back is paid out again when it was cash, and a gift never is', async () => {
  const { nawaina, agent, support } = world;
  const two = await world.both();
  await topUp(nawaina, agent, two.captain, 100_00);
  await gift(two.captain, 10_00);
  // 15 are taken: 10 of the gift and 5 of the cash.
  const { rideId } = await world.ride(150_00, 150_00, two);
  expect(await most(two.captain)).toBe(90_00);
  await nawaina.query(`begin; set local session_replication_role = replica;
    update rides set marks = array['reason_disputed'] where id = '${rideId}'; commit;`);
  good(await correct(nawaina, support, { rideId }));
  expect(await most(two.captain)).toBe(100_00);
});

test('AC-7 the balance falls while the question waits: the yes is refused, and nobody has lost anything', async () => {
  const { nawaina, agent, accountant, support, balanceOf } = world;
  const { captain } = await world.both();
  await topUp(nawaina, agent, captain, 100_00);
  const { id } = await offerPayout(nawaina, accountant, captain, 100_00);
  good(await correct(nawaina, support, { captainId: captain.id, amount: -30_00 }));
  expect(await say(nawaina, captain, id, 'confirm')).toMatchObject({
    ...{ status: 409, body: { code: 'more_than_refundable' } },
  });
  expect(await balanceOf(captain)).toBe(70_00);
  expect((await moneyOf(nawaina, captain)).handover).toMatchObject({ id, state: 'cancelled' });
  await payOut(nawaina, accountant, captain, 70_00);
  expect(await balanceOf(captain)).toBe(0);
});

test('AC-7 a no, a cancellation and 15 minutes leave the balance, and one question waits at a time', async () => {
  const { nawaina, agent, accountant, owner, balanceOf } = world;
  const { captain } = await world.both();
  const stranger = await world.both();
  await topUp(nawaina, agent, captain, 100_00);

  const first = await offerPayout(nawaina, accountant, captain, 50_00);
  expect(await say(nawaina, stranger.captain, first.id, 'confirm')).toMatchObject({ status: 404 });
  expect(await writePayout(nawaina, owner, captain, 20_00)).toMatchObject({
    ...{ status: 409, body: { code: 'handover_waiting' } },
  });
  await expect(offerTopUp(nawaina, agent, captain, 100_00)).rejects.toThrow('handover_waiting');
  good(await say(nawaina, captain, first.id, 'decline'));

  const second = await offerPayout(nawaina, accountant, captain, 50_00);
  // Any colleague, as with a settlement.
  good(await cancelPayout(nawaina, owner, second.id));
  expect(await say(nawaina, captain, second.id, 'confirm')).toMatchObject({
    ...{ status: 409, body: { code: 'handover_over', reason: 'cancelled' } },
  });

  const third = await offerPayout(nawaina, accountant, captain, 50_00);
  for (const { id } of [first, second, third]) await letHandoverAge(nawaina, id, 16 * 60);
  expect(await say(nawaina, captain, third.id, 'confirm')).toMatchObject({
    ...{ status: 409, body: { code: 'handover_over', reason: 'expired' } },
  });
  expect(await balanceOf(captain)).toBe(100_00);

  for (let round = 0; round < 8; round += 1) {
    const { id } = await offerPayout(nawaina, accountant, captain, 10_00);
    const before = await balanceOf(captain);
    const both = [() => say(nawaina, captain, id, 'confirm'), () => cancelPayout(nawaina, accountant, id)];
    const answers = await Promise.all((round % 2 ? both : both.reverse()).map((go) => go()));
    expect(countedOf(answers)).toEqual({ counted: 1, codes: ['handover_over'] });
    const { handover } = await moneyOf(nawaina, captain);
    expect(await balanceOf(captain)).toBe(before - (handover?.state === 'confirmed' ? 10_00 : 0));
  }
});

test('AC-7 also for one who is suspended', async () => {
  const { nawaina, agent, accountant, balanceOf } = world;
  const { captain } = await world.both();
  await topUp(nawaina, agent, captain, 100_00);
  good(await suspend(nawaina, world.owner, captain));
  await payOut(nawaina, accountant, captain, 100_00);
  expect(await balanceOf(captain)).toBe(0);
});

/**
 * The rule of the spec once more, written down plainly: cash fills a debt first and then "paid in", a gift the same way
 * "given"; what is taken uses "given" first. In pounds.
 */
type Step = { do: 'topUp' | 'gift' | 'take' | 'payOut'; tens: number };
function allowed(steps: Step[]) {
  let [paid, given, debt] = [0, 0, 0];
  const done: Step[] = [];
  for (const step of steps) {
    const n = step.tens * 10;
    if (step.do === 'topUp' || step.do === 'gift') {
      const rest = Math.max(0, n - debt);
      debt = Math.max(0, debt - n);
      if (step.do === 'topUp') paid += rest;
      else given += rest;
    } else if (step.do === 'take') {
      const fromGiven = Math.min(given, n);
      const fromPaid = Math.min(paid, n - fromGiven);
      [given, paid] = [given - fromGiven, paid - fromPaid];
      debt += n - fromGiven - fromPaid;
    } else {
      if (paid < 10) continue;
      const out = Math.min(n, paid);
      paid -= out;
      done.push({ do: 'payOut', tens: out / 10 });
      continue;
    }
    done.push(step);
  }
  return { most: paid * 100, balance: (paid + given - debt) * 100, done };
}

test('AC-7 after any sequence what comes back is what was paid in and not used', async () => {
  const { nawaina, agent, accountant, owner, support, balanceOf, expectSound } = world;
  const steps = fc.array(
    fc.record({
      do: fc.constantFrom('topUp', 'gift', 'take', 'payOut') as fc.Arbitrary<Step['do']>,
      tens: fc.integer({ min: 1, max: 6 }),
    }),
    { minLength: 1, maxLength: 9 },
  );
  await fc.assert(
    fc.asyncProperty(steps, async (wanted) => {
      const { captain } = await world.both();
      const { most: expected, balance, done } = allowed(wanted);
      for (const [index, { do: what, tens }] of done.entries()) {
        const amount = tens * 10_00;
        // Three who correct, so that no limit of one person is reached.
        const who = [support, accountant, owner][index % 3] ?? support;
        if (what === 'topUp') await topUp(nawaina, agent, captain, amount);
        else if (what === 'payOut') await payOut(nawaina, accountant, captain, amount);
        else {
          const signed = what === 'gift' ? amount : -amount;
          good(await correct(nawaina, who, { captainId: captain.id, amount: signed }));
        }
      }
      expect(await balanceOf(captain)).toBe(balance);
      expect(await most(captain)).toBe(expected);
    }),
    { numRuns: 25 },
  );
  await expectSound();
}, 240_000);
