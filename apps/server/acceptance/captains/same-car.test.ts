// S-016, AC-11: two captains with one car take turns.
import type { TestEnvironment } from '@nawaina/test-environment';
import {
  activate,
  fadi,
  good,
  newPlate,
  office,
  openApplication,
  prepare,
} from '@nawaina/test-environment/captains';
import { ask, codeFor, enter } from '@nawaina/test-environment/phones';
import type { Staff } from '@nawaina/test-environment/staff';
import { afterAll, beforeAll, expect, test } from 'vitest';
import { startOffice } from './world.ts';

let nawaina: TestEnvironment;
let reviewer: Staff;
beforeAll(async () => {
  ({ nawaina, reviewer } = await startOffice());
});
afterAll(() => nawaina?.close());

async function captainWith(plate: string, firstName: string, type: 'taxi' | 'private' = 'taxi') {
  const about = { ...fadi({ plate, type }), firstName };
  good(await activate(nawaina, reviewer, await prepare(nawaina, reviewer, about)));
  const { number } = about;
  const { body } = await enter(nawaina, number, await codeFor(nawaina, number, 'captain'), 'captain');
  const token = String(body.token);
  return {
    work: (atWork: boolean) => ask(nawaina, 'POST', 'captain/work', { token, body: { atWork } }),
    name: `${firstName} ${about.lastName}`,
  };
}

test('AC-11 the reviewer reads who else has this car, and only one of the two is at work', async () => {
  const plate = newPlate();
  const first = await captainWith(plate, 'باسل');
  // Written with its spaces elsewhere and in Arabic digits it is the same plate.
  const arabic = `${plate.slice(0, 3)}${plate.slice(4, 7)} ${plate.slice(7)}`.replace(/\d/g, (digit) =>
    String.fromCharCode(0x660 + Number(digit)),
  );
  const application = await openApplication(nawaina, reviewer, fadi({ plate: arabic }));
  expect(application.sameCar.map(({ name }) => name)).toEqual([first.name]);
  // The same digits on another type are another car.
  const priv = await openApplication(nawaina, reviewer, fadi({ plate, type: 'private' }));
  expect(priv.sameCar).toEqual([]);

  const second = await captainWith(arabic, 'فادي');
  for (let round = 0; round < 10; round += 1) {
    const answers = await Promise.all([first.work(true), second.work(true)]);
    const good_ = answers.filter(({ status }) => status < 300);
    expect(good_).toHaveLength(1);
    expect(answers.find(({ status }) => status >= 300)).toMatchObject({
      ...{ status: 409, body: { code: 'car_busy' } },
    });
    const [winner, loser] = (answers[0]?.status ?? 500) < 300 ? [first, second] : [second, first];
    expect((await winner.work(false)).status).toBeLessThan(300);
    expect((await loser.work(true)).status).toBeLessThan(300);
    expect((await loser.work(false)).status).toBeLessThan(300);
  }
  const [captain] = good<{ captains: { id: string }[] }>(
    await office(nawaina, reviewer, 'GET', `captains?search=${encodeURIComponent(first.name)}`),
  ).captains;
  expect(good(await office(nawaina, reviewer, 'GET', `captains/${captain?.id}`)).sameCar).toEqual([
    expect.objectContaining({ name: second.name }),
  ]);
});
