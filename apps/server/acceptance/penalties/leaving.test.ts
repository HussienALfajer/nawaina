// S-028, AC-16: people who delete their account, and what they owe or are owed.
import { deleteAccount, leavingOf, rowsWith } from '@nawaina/test-environment/leaving';
import {
  answerPenalty,
  askCaptain,
  cancelledLate,
  driven,
  object,
  owedBy,
  penaltiesAt,
  startedAfter,
} from '@nawaina/test-environment/penalties';
import { act, good, newCaptain, setAtWork, THERE } from '@nawaina/test-environment/rides';
import { DAY, letTheWorldAge } from '@nawaina/test-environment/signals';
import { afterAll, beforeAll, expect, test } from 'vitest';
import { type Penalties, startPenalties } from './world.ts';

let world: Penalties;
beforeAll(async () => {
  world = await startPenalties();
}, 120_000);
afterAll(() => world?.close());
const MARK = 'كلمةسرّي';
const stateOf = async (id: string) =>
  (await world.nawaina.query<{ state: string }>('select state from ride_penalties where id = $1', [id]))[0]
    ?.state;

test('AC-16 a customer who leaves: nobody waits for the amount any more, and no word is left', async () => {
  const { nawaina, support, both } = world;
  const two = await both();
  const open = await cancelledLate(nawaina, two);
  const looked = await cancelledLate(nawaina, two);
  good(await object(nawaina, two.customer, looked.id, `لم يتصل بي، ${MARK}`));
  good(await askCaptain(nawaina, support, looked.id));
  await letTheWorldAge(nawaina, 2 * DAY);
  expect(await rowsWith(nawaina, [MARK])).not.toEqual([]);
  // An open objection does not hold it up.
  expect((await leavingOf(nawaina, two.customer)).blocked).toBeNull();
  good(await deleteAccount(nawaina, two.customer));
  expect([await stateOf(open.id), await stateOf(looked.id)]).toEqual(['lapsed', 'lapsed']);
  expect(await rowsWith(nawaina, [MARK])).toEqual([]);
  for (const one of await penaltiesAt(nawaina, two.captain)) expect(one.state).toBe('lapsed');
  expect((await answerPenalty(nawaina, two.captain, looked.id, 'متأخر')).status).toBe(409);
});

test('AC-16 a captain who leaves: the sheet says what is lost, and the customer owes nothing more', async () => {
  const { nawaina, support, both, costs } = world;
  const two = await both();
  const penalty = await cancelledLate(nawaina, two);
  const looked = await cancelledLate(nawaina, two);
  good(await object(nawaina, two.customer, looked.id));
  good(await askCaptain(nawaina, support, looked.id));
  good(await answerPenalty(nawaina, two.captain, looked.id, `كنت هناك، ${MARK}`));
  await letTheWorldAge(nawaina, 8 * DAY);
  expect(await leavingOf(nawaina, two.captain)).toMatchObject({ blocked: null, penalties: 100_00 });
  good(await deleteAccount(nawaina, two.captain));
  expect([await stateOf(penalty.id), await stateOf(looked.id)]).toEqual(['lapsed', 'lapsed']);
  expect(await rowsWith(nawaina, [MARK])).toEqual([]);
  expect(await owedBy(nawaina, two.customer)).toMatchObject({ owed: 0, mustTalk: false });
  await costs(160_00);
  const ride = await driven(nawaina, { captain: await newCaptain(nawaina), customer: two.customer });
  expect(ride.cash).toMatchObject({ penalties: 0, due: 160_00 });
});

test('AC-16 while a running ride collects it the captain is refused, like with an amount that waits', async () => {
  const { nawaina, both, balanceOf, costs } = world;
  const first = await both();
  await cancelledLate(nawaina, first);
  await letTheWorldAge(nawaina, 8 * DAY);
  await costs(160_00);
  expect((await leavingOf(nawaina, first.captain)).blocked).toBeNull();
  const two = { captain: await newCaptain(nawaina), customer: first.customer };
  const id = await startedAfter(nawaina, two);
  expect((await leavingOf(nawaina, first.captain)).blocked).toMatchObject({ reason: 'correction' });
  expect(await deleteAccount(nawaina, first.captain)).toMatchObject({
    ...{ status: 409, body: { code: 'deletion_blocked', reason: 'correction' } },
  });
  good(await act(nawaina, two.captain, id, 'finish', { place: THERE, received: 210_00 }));
  await setAtWork(nawaina, two.captain, false);
  // Now it is theirs, and comes back in cash first.
  expect(await balanceOf(first.captain)).toBe(50_00);
  expect((await leavingOf(nawaina, first.captain)).blocked).toMatchObject({ reason: 'balance' });
});
